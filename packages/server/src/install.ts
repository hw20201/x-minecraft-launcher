import { MinecraftFolder, Version } from '@xmcl/core'
import { createFabricInstallWorkflow } from '@xmcl/installer/fabric'
import {
  createNodeInstallRuntime,
  executeInstallManifest,
  executeInstallWorkflow,
  type InstallManifest,
} from '@xmcl/installer/installManifest'
import { resolveLibraryInstallFiles, type LibraryOptions } from '@xmcl/installer/libraries'
import {
  resolveMinecraftJarInstallFile,
  resolveMinecraftServerProfileTask,
  resolveMinecraftVersionJsonInstallFile,
  type JarOption,
} from '@xmcl/installer/minecraft'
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
}

const VERSION_MANIFEST_URL = 'https://launchermeta.mojang.com/mc/game/version_manifest.json'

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
  if (options.loader === 'forge' || options.loader === 'neoforge') {
    throw new Error('Forge/NeoForge server install is not implemented yet in xmcl-server')
  }
  if ((options.loader === 'fabric' || options.loader === 'quilt') && !options.loaderVersion) {
    throw new Error(`--loader-version is required for the ${options.loader} loader`)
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
