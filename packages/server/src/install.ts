import { MinecraftFolder, Version } from '@xmcl/core'
import { createFabricInstallWorkflow } from '@xmcl/installer/fabric'
import {
  DEFAULT_FORGE_MAVEN,
  resolveForgeArtifactVersion,
  resolveForgeInstallerFile,
  type InstallForgeOptions,
} from '@xmcl/installer/forge'
import {
  createModernForgeInstallWorkflow,
  type ModernForgeInstallResult,
} from '@xmcl/installer/forgeWorkflow'
import {
  createNodeInstallRuntime,
  executeInstallManifest,
  executeInstallWorkflow,
  type InstallFile,
  type InstallManifest,
  type InstallRuntime,
  type InstallWorkflow,
} from '@xmcl/installer/installManifest'
import { resolveLibraryInstallFiles, type LibraryOptions } from '@xmcl/installer/libraries'
import {
  resolveMinecraftJarInstallFile,
  resolveMinecraftServerProfileTask,
  resolveMinecraftVersionJsonInstallFile,
  type JarOption,
} from '@xmcl/installer/minecraft'
import { resolveNeoForgedInstallerFile } from '@xmcl/installer/neoforge'
import { createQuiltInstallWorkflow } from '@xmcl/installer/quilt'
import type { ServerContext } from './context'
import { checksum, downloadFiles, resolveMirrorUrl, resolveMirrorUrls } from './download'

export type ServerLoader = 'fabric' | 'quilt' | 'forge' | 'neoforge'

export interface InstallServerOptions {
  minecraft: string
  loader?: ServerLoader
  loaderVersion?: string
  /** BMCLAPI-compatible mirror root, e.g. https://bmclapi2.bangbang93.com */
  mirror?: string
  /** Java executable used by the Forge/NeoForge installer processors. Defaults to `java` on PATH. */
  java?: string
}

const VERSION_MANIFEST_URL = 'https://launchermeta.mojang.com/mc/game/version_manifest.json'
const NEOFORGE_MAVEN = 'https://maven.neoforged.net/releases'

interface VersionManifest {
  versions: Array<{
    id: string
    type: string
    url: string
    time: string
    releaseTime: string
    sha1?: string
  }>
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`GET ${url} failed: HTTP ${response.status}`)
  return (await response.json()) as T
}

/**
 * Install a dedicated server runtime into `<root>/versions`, `<root>/libraries`
 * and `<root>/assets`, then record the resulting server profile id in the
 * instance state file.
 */
export async function installServer(
  ctx: ServerContext,
  options: InstallServerOptions,
): Promise<string> {
  if (!options.minecraft) {
    throw new Error('A Minecraft version is required, e.g. `xmcl-server install 1.21.4`')
  }
  if (options.loader && !options.loaderVersion) {
    throw new Error(`--loader-version is required for the ${options.loader} loader`)
  }
  if (options.loader === 'forge' && options.minecraft.startsWith('1.4.')) {
    throw new Error(
      'Forge 1.4.x universal installers are not supported by xmcl-server; use Forge 1.5 or newer',
    )
  }

  const mirror = options.mirror
  const folder = ctx.minecraft
  const manifest = await fetchJson<VersionManifest>(
    resolveMirrorUrl(VERSION_MANIFEST_URL, mirror),
  )
  const metadata = manifest.versions.find((version) => version.id === options.minecraft)
  if (!metadata) throw new Error(`Unknown Minecraft version: ${options.minecraft}`)

  const installOptions: JarOption & LibraryOptions = {
    checksum,
    json: (version) => resolveMirrorUrls([version.url], mirror),
    server: (version) => resolveMirrorUrls([version.downloads.server!.url], mirror),
    libraryHost: (library) =>
      library.download.url ? resolveMirrorUrls([library.download.url], mirror) : undefined,
  }

  const runtime = createNodeInstallRuntime({
    checksum,
    download: (files) => downloadFiles(files, { mirror, log: ctx.log }),
  })

  ctx.log(`installing Minecraft ${options.minecraft} server files`)
  const versionJson = resolveMinecraftVersionJsonInstallFile(metadata, folder, installOptions)
  await downloadFiles([versionJson], { mirror, log: ctx.log })

  const resolved = await Version.parse(folder, options.minecraft)
  const files = resolveLibraryInstallFiles(resolved.libraries, folder, installOptions)
  const serverJar = resolveMinecraftJarInstallFile(resolved, {
    ...installOptions,
    side: 'server',
  })
  if (!serverJar) {
    throw new Error(`Minecraft ${options.minecraft} does not provide a server jar`)
  }
  files.push(serverJar)

  const plan: InstallManifest = {
    schemaVersion: 1,
    tasks: [
      { id: 'server-files', type: 'files', files },
      { ...resolveMinecraftServerProfileTask(resolved), dependsOn: ['server-files'] },
    ],
  }
  await executeInstallManifest(plan, runtime, {
    onEvent: (event) => {
      if (event.type === 'task-end' && event.error) {
        ctx.warn(`install task ${event.task.id} failed after ${event.duration}ms`)
      }
    },
  })

  let version = options.minecraft
  if (options.loader === 'fabric') {
    ctx.log(`installing Fabric loader ${options.loaderVersion}`)
    version = await executeInstallWorkflow(
      createFabricInstallWorkflow({
        minecraft: ctx.root,
        minecraftVersion: options.minecraft,
        version: options.loaderVersion!,
        side: 'server',
        profileUrls: resolveMirrorUrls(
          [
            `https://meta.fabricmc.net/v2/versions/loader/${options.minecraft}/${options.loaderVersion}/server/json`,
          ],
          mirror,
        ),
      }),
      runtime,
    )
  } else if (options.loader === 'quilt') {
    ctx.log(`installing Quilt loader ${options.loaderVersion}`)
    version = await executeInstallWorkflow(
      createQuiltInstallWorkflow({
        minecraft: ctx.root,
        minecraftVersion: options.minecraft,
        version: options.loaderVersion!,
        side: 'server',
        profileUrls: resolveMirrorUrls(
          [
            `https://meta.quiltmc.org/v3/versions/loader/${options.minecraft}/${options.loaderVersion}/server/json`,
          ],
          mirror,
        ),
      }),
      runtime,
    )
  } else if (options.loader === 'forge' || options.loader === 'neoforge') {
    version = await installForgeServerLoader(ctx, runtime, options, installOptions)
  }

  // Only report success once the profile consumed by `start` really resolves.
  await Version.parseServer(folder, version)
  await ctx.writeState({ version })
  ctx.log(`installed server profile: ${version}`)
  return version
}

export function resolveServerFolder(ctx: ServerContext): MinecraftFolder {
  return ctx.minecraft
}

export interface ResolvedForgeInstaller {
  artifactVersion: string
  installer: InstallFile
}

/**
 * Map a user supplied NeoForge version onto its maven coordinates.
 *
 * NeoForge inherited Forge's `1.20.1-47.x` version scheme before moving to the
 * `21.x` one; those artifacts live on the Forge maven under the `forge`
 * project name.
 */
export function resolveNeoForgeCoordinates(
  minecraftVersion: string,
  loaderVersion: string,
): { project: 'forge' | 'neoforge'; version: string } {
  const legacy =
    loaderVersion.startsWith('47.') || loaderVersion.startsWith(`${minecraftVersion}-47.`)
  if (!legacy) return { project: 'neoforge', version: loaderVersion }
  return {
    project: 'forge',
    version: loaderVersion.startsWith(`${minecraftVersion}-`)
      ? loaderVersion
      : `${minecraftVersion}-${loaderVersion}`,
  }
}

/**
 * Resolve the Forge installer jar for a Minecraft version and Forge version.
 *
 * Forge's artifact version is the Minecraft-prefixed maven version
 * (`1.20.1-47.3.0`), and 1.7/1.8 append the Minecraft version again
 * (`1.7.10-10.13.4.1614-1.7.10`); both are handled by `resolveForgeArtifactVersion`.
 */
export function resolveForgeServerInstaller(
  minecraft: MinecraftFolder,
  minecraftVersion: string,
  loaderVersion: string,
  options: InstallForgeOptions,
): ResolvedForgeInstaller {
  const artifactVersion = resolveForgeArtifactVersion(minecraftVersion, loaderVersion)
  const installer = resolveForgeInstallerFile(artifactVersion, undefined, minecraft, options).file
  return { artifactVersion, installer }
}

export interface ForgeServerInstallWorkflowOptions {
  minecraft: MinecraftFolder
  minecraftVersion: string
  loader: 'forge' | 'neoforge'
  artifactVersion: string
  installer: InstallFile
  java?: string
  installOptions: InstallForgeOptions
}

/**
 * Create the server-side Forge/NeoForge install workflow.
 *
 * The shared `@xmcl/installer` workflow downloads the installer, runs its
 * processors (which patch the vanilla server jar and extract the loader
 * libraries) and then writes `versions/<id>/server.json`. That profile is
 * exactly what `Version.parseServer` reads in `start`, so no separate launch
 * script handling is needed.
 */
export function createForgeServerInstallWorkflow(
  options: ForgeServerInstallWorkflowOptions,
): InstallWorkflow<ModernForgeInstallResult> {
  return createModernForgeInstallWorkflow({
    id: `${options.loader}:${options.artifactVersion}`,
    minecraft: options.minecraft,
    minecraftVersion: options.minecraftVersion,
    installer: options.installer,
    artifactVersion: options.artifactVersion,
    java: options.java ?? 'java',
    installOptions: options.installOptions,
    side: 'server',
    postprocessMetadata: {
      loader: options.loader,
      minecraftVersion: options.minecraftVersion,
      side: 'server',
    },
  })
}

async function installForgeServerLoader(
  ctx: ServerContext,
  runtime: InstallRuntime,
  options: InstallServerOptions,
  installOptions: JarOption & LibraryOptions,
): Promise<string> {
  const loader = options.loader === 'neoforge' ? 'neoforge' : 'forge'
  const loaderVersion = options.loaderVersion!
  // Some libraries referenced by the installer profile carry no download URL;
  // retry those on the loader mavens instead of Maven Central.
  const forgeInstallOptions: InstallForgeOptions = {
    ...installOptions,
    mavenHost: [DEFAULT_FORGE_MAVEN, NEOFORGE_MAVEN],
  }
  let artifactVersion: string
  let installer: InstallFile
  if (loader === 'forge') {
    const resolved = resolveForgeServerInstaller(
      ctx.minecraft,
      options.minecraft,
      loaderVersion,
      forgeInstallOptions,
    )
    artifactVersion = resolved.artifactVersion
    installer = resolved.installer
  } else {
    const coordinates = resolveNeoForgeCoordinates(options.minecraft, loaderVersion)
    artifactVersion = coordinates.version
    installer = (
      await resolveNeoForgedInstallerFile(
        coordinates.project,
        coordinates.version,
        ctx.minecraft,
        forgeInstallOptions,
      )
    ).file
  }

  ctx.log(`installing ${loader} loader ${artifactVersion}`)
  const result = await executeInstallWorkflow(
    createForgeServerInstallWorkflow({
      minecraft: ctx.minecraft,
      minecraftVersion: options.minecraft,
      loader,
      artifactVersion,
      installer,
      java: options.java,
      installOptions: forgeInstallOptions,
    }),
    runtime,
    {
      onEvent: (event) => {
        if (event.type === 'task-end' && event.error) {
          ctx.warn(`install task ${event.task.id} failed after ${event.duration}ms`)
        }
      },
    },
  )
  return result.version
}
