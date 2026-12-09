import { MinecraftFolder } from '@xmcl/core'
import { DEFAULT_FORGE_MAVEN } from '@xmcl/installer/forge'
import { mkdtemp, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { createServerContext } from './context'
import {
  createForgeServerInstallWorkflow,
  installServer,
  resolveForgeServerInstaller,
  resolveNeoForgeCoordinates,
} from './install'

const dirs: string[] = []

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'xmcl-server-install-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('loader coordinates', () => {
  it('maps NeoForge versions from the 21.x scheme onto the neoforge maven', () => {
    expect(resolveNeoForgeCoordinates('1.21.1', '21.1.0')).toEqual({
      project: 'neoforge',
      version: '21.1.0',
    })
  })

  it('keeps the 1.20.1 NeoForge distribution on the forge maven', () => {
    expect(resolveNeoForgeCoordinates('1.20.1', '47.1.106')).toEqual({
      project: 'forge',
      version: '1.20.1-47.1.106',
    })
    expect(resolveNeoForgeCoordinates('1.20.1', '1.20.1-47.1.106')).toEqual({
      project: 'forge',
      version: '1.20.1-47.1.106',
    })
  })
})

describe('forge installer resolution', () => {
  const folder = MinecraftFolder.from(join(tmpdir(), 'xmcl-server-install-fixture'))

  it('resolves the Forge installer with the minecraft-prefixed artifact version', () => {
    const { artifactVersion, installer } = resolveForgeServerInstaller(folder, '1.20.1', '47.3.0', {})
    expect(artifactVersion).toBe('1.20.1-47.3.0')
    expect(installer.path).toBe(
      join(
        folder.libraries,
        'net/minecraftforge/forge/1.20.1-47.3.0/forge-1.20.1-47.3.0-installer.jar',
      ),
    )
    expect(installer.urls[0]).toBe(
      `${DEFAULT_FORGE_MAVEN}/net/minecraftforge/forge/1.20.1-47.3.0/forge-1.20.1-47.3.0-installer.jar`,
    )
  })

  it('keeps the doubled minecraft suffix used by 1.7 and 1.8 artifacts', () => {
    expect(resolveForgeServerInstaller(folder, '1.7.10', '10.13.4.1614', {}).artifactVersion).toBe(
      '1.7.10-10.13.4.1614-1.7.10',
    )
  })
})

describe('forge server install workflow', () => {
  it('starts by downloading the resolved installer', async () => {
    const folder = MinecraftFolder.from(join(tmpdir(), 'xmcl-server-install-fixture'))
    const installer = {
      path: join(
        folder.libraries,
        'net/minecraftforge/forge/1.20.1-47.3.0/forge-1.20.1-47.3.0-installer.jar',
      ),
      urls: ['https://example.invalid/forge-installer.jar'],
      validator: 'zip' as const,
    }
    const workflow = createForgeServerInstallWorkflow({
      minecraft: folder,
      minecraftVersion: '1.20.1',
      loader: 'forge',
      artifactVersion: '1.20.1-47.3.0',
      installer,
      installOptions: {},
    })
    await expect(workflow.next()).resolves.toEqual({
      done: false,
      plan: {
        schemaVersion: 1,
        tasks: [{ id: 'forge:1.20.1-47.3.0:installer', type: 'files', files: [installer] }],
      },
    })
  })
})

describe('installServer loader validation', () => {
  it('requires a loader version before touching the network', async () => {
    const ctx = createServerContext(await tempDir())
    await expect(installServer(ctx, { minecraft: '1.20.1', loader: 'forge' })).rejects.toThrow(
      '--loader-version is required for the forge loader',
    )
    await expect(installServer(ctx, { minecraft: '1.21.1', loader: 'neoforge' })).rejects.toThrow(
      '--loader-version is required for the neoforge loader',
    )
  })

  it('rejects the unsupported Forge 1.4.x universal installer', async () => {
    const ctx = createServerContext(await tempDir())
    await expect(
      installServer(ctx, { minecraft: '1.4.7', loader: 'forge', loaderVersion: '6.6.2.534' }),
    ).rejects.toThrow('Forge 1.4.x')
  })
})
