import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createNodeInstallRuntime, executeInstallManifest, type InstallFile, type InstallManifest } from '@xmcl/installer'
import type { Settings } from '@xmcl/runtime-api'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ObjectFactory } from '../app/objectRegistry'
import { GFW, kGFW } from '../infra/gfw'
import { kSettings } from '../settings'

const inspectJava = vi.hoisted(() => vi.fn())
vi.mock('@xmcl/installer', async (importOriginal) => ({
  ...await importOriginal<typeof import('@xmcl/installer')>(),
  resolveJava: inspectJava,
}))
vi.mock('~/util/taskHelper', () => ({ getTracker: vi.fn() }))

import { installJavaRuntime } from './JavaInstall'

const bmcl = { name: 'bmcl', url: 'https://bmclapi2.bangbang93.com' }
const campus = { name: 'campus', url: 'https://mirror.example.test/bmclapi' }
const manifestUrl = 'https://piston-meta.mojang.com/v1/packages/runtime/manifest.json'
const fileUrl = 'https://piston-data.mojang.com/v1/objects/java/linux/java'
const payload = Buffer.from('verified java runtime')
const sha = (algorithm: string, bytes: Uint8Array) => createHash(algorithm).update(bytes).digest('hex')
const mirrored = (url: string, base = bmcl.url) => base + new URL(url).pathname

describe('Java runtime mirror policy', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'xmcl-java-mirror-'))
    inspectJava.mockReset().mockImplementation(async (path: string) => ({ path, version: '17.0.2', majorVersion: 17 }))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  function fixture(options: {
    preference?: string
    inside?: boolean
    apiSets?: Settings['apiSets']
    source?: string
    fileSource?: string
    archive?: boolean
    manifestFetch?: (url: string, init?: RequestInit) => Promise<Response>
    download?: (files: InstallFile[]) => Promise<void>
  } = {}) {
    const source = options.source ?? manifestUrl
    const manifest = Buffer.from(JSON.stringify({ files: {
      'bin/java': {
        type: 'file', executable: true,
        downloads: { raw: { url: options.fileSource ?? fileUrl, sha1: sha('sha1', payload), size: payload.length } },
      },
    } }))
    const metadataUrl = `https://meta.prismlauncher.org/v1/${options.archive ? 'net.adoptium.java' : 'net.minecraft.java'}/java17.json`
    const metadata = { runtimes: [{
      name: 'runtime17.0.2', vendor: options.archive ? 'eclipse' : 'mojang', runtimeOS: 'linux-x64',
      downloadType: options.archive ? 'archive' : 'manifest', url: source,
      checksum: { type: 'SHA-256', hash: sha('sha256', manifest).toUpperCase() },
    }] }
    const registry = new ObjectFactory()
    registry.register(kSettings, {
      apiSetsPreference: options.preference ?? 'bmcl', apiSets: options.apiSets ?? [bmcl],
    } as never)
    const gfw = new GFW(new Promise(() => {}))
    gfw.inside = options.inside ?? false
    registry.register(kGFW, gfw)
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === metadataUrl) return new Response(JSON.stringify(metadata))
      return options.manifestFetch ? options.manifestFetch(url, init) : new Response(manifest)
    })
    const app = {
      platform: { os: 'linux', arch: 'x64' }, registry, fetch,
      mutex: { of: () => ({ runExclusive: (action: () => Promise<unknown>) => action() }) },
    }
    const downloads: InstallFile[][] = []
    const runtime = createNodeInstallRuntime({
      download: async (files) => {
        downloads.push(files)
        if (options.download) return options.download(files)
        for (const file of files) {
          await mkdir(dirname(file.path), { recursive: true })
          await writeFile(file.path, payload)
        }
      },
      checksum: async (path, algorithm) => sha(algorithm, await readFile(path)),
    })
    const controller = new AbortController()
    const install = vi.fn(async (plan: InstallManifest, context: { signal: AbortSignal }) => {
      await executeInstallManifest(plan, runtime, { signal: context.signal, wait: async () => {} })
    })
    const activate = vi.fn(async (path: string) => ({ path, version: '17.0.2', majorVersion: 17 }))
    return {
      app, registry, metadataUrl, manifest, fetch, install, downloads, controller, activate,
      run: () => installJavaRuntime(
        app as never, ((...parts: string[]) => join(root, ...parts)) as never,
        { install } as never, { controller } as never,
        options.archive ? 'net.adoptium.java' : 'net.minecraft.java', 'java17', 17, activate,
      ),
    }
  }

  it('uses the preferred mirror first, deduplicates URLs and preserves file validation and layout', async () => {
    const f = fixture({ preference: 'campus', apiSets: [bmcl, campus, { name: 'duplicate', url: campus.url }] })
    // A real registry can contain an unresolved service without explicit source choices waiting for it.
    f.app.registry = new ObjectFactory().register(kSettings, {
      apiSetsPreference: 'campus', apiSets: [bmcl, campus, { name: 'duplicate', url: campus.url }],
    } as never)
    void f.app.registry.get(kGFW)
    const get = vi.spyOn(f.app.registry, 'getIfPresent')
    const java = await f.run()
    expect(get).toHaveBeenCalledExactlyOnceWith(kSettings)
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual([f.metadataUrl, mirrored(manifestUrl, campus.url)])
    expect(f.downloads[0][0]).toMatchObject({
      urls: [mirrored(fileUrl, campus.url), mirrored(fileUrl), fileUrl],
      checksum: { algorithm: 'sha1', value: sha('sha1', payload) }, size: payload.length,
    })
    expect(f.install.mock.calls[0][0].tasks[1]).toMatchObject({
      type: 'materialize', dependsOn: ['java-runtime-files'], operations: [{ type: 'chmod', mode: 0o755 }],
    })
    expect(f.install.mock.calls[0][1].signal).toBe(f.controller.signal)
    expect(await readFile(java.path)).toEqual(payload)
  })

  it('honors official preference without waiting for a pending GFW registry entry', async () => {
    const f = fixture({ preference: 'mojang', inside: true })
    f.app.registry = new ObjectFactory().register(kSettings, { apiSetsPreference: 'mojang', apiSets: [bmcl] } as never)
    void f.app.registry.get(kGFW)
    await f.run()
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual([f.metadataUrl, manifestUrl])
    expect(f.downloads[0][0].urls).toEqual([fileUrl])
  })

  it.each([
    { mode: 'automatic outside China', inside: false, mirror: false },
    { mode: 'automatic inside China', inside: true, mirror: true },
    { mode: 'missing settings', inside: true, mirror: false },
    { mode: 'missing registry', inside: true, mirror: false },
  ])('uses the existing policy with $mode', async ({ mode, inside, mirror }) => {
    const f = fixture({ preference: '', inside })
    if (mode === 'missing settings') f.app.registry = new ObjectFactory().register(kGFW, new GFW(Promise.resolve('cn')))
    if (mode === 'missing registry') Object.assign(f.app, { registry: undefined })
    await f.run()
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual([f.metadataUrl, mirror ? mirrored(manifestUrl) : manifestUrl])
    expect(f.downloads[0][0].urls).toEqual(mirror ? [mirrored(fileUrl), fileUrl] : [fileUrl])
  })

  it.each(['HTTP failure', 'network failure', 'checksum mismatch'])('falls back to verified official metadata on %s', async (failure) => {
    const f = fixture({ manifestFetch: async (url) => {
      if (url === manifestUrl) return new Response(f.manifest)
      if (failure === 'network failure') throw new Error('mirror offline')
      return failure === 'HTTP failure' ? new Response('', { status: 503 }) : new Response('{}')
    } })
    await f.run()
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual([f.metadataUrl, mirrored(manifestUrl), manifestUrl])
    expect(f.fetch.mock.calls.slice(1).every(([, init]) => init?.signal === f.controller.signal)).toBe(true)
  })

  it('rejects when every runtime manifest fails its checksum', async () => {
    const f = fixture({ manifestFetch: async () => new Response('{}') })
    await expect(f.run()).rejects.toThrow('Runtime manifest checksum mismatch')
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual([f.metadataUrl, mirrored(manifestUrl), manifestUrl])
    expect(f.install).not.toHaveBeenCalled()
  })

  it('retries a corrupt mirrored runtime file from the official URL with the existing installer', async () => {
    const f = fixture({ download: async (files) => {
      for (const file of files) {
        await mkdir(dirname(file.path), { recursive: true })
        await writeFile(file.path, file.urls[0] === fileUrl ? payload : 'corrupted mirror file')
      }
    } })
    await f.run()
    expect(f.downloads.map((files) => files[0].urls[0])).toEqual([mirrored(fileUrl), fileUrl])
    const originalTask = f.install.mock.calls[0][0].tasks[0]
    expect(originalTask.type === 'files' && originalTask.files[0].urls).toEqual([mirrored(fileUrl), fileUrl])
  })

  it.each([
    'https://vendor.example.test/java/manifest.json',
    'https://piston-meta.mojang.com.vendor.example.test/java/manifest.json',
  ])('keeps non-Mojang manifest and file URLs unchanged: %s', async (source) => {
    const f = fixture({ source, fileSource: source.replace('manifest.json', 'java') })
    await f.run()
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual([f.metadataUrl, source])
    expect(f.downloads[0][0].urls).toEqual([source.replace('manifest.json', 'java')])
  })

  it('keeps third-party archive URLs and checksums unchanged', async () => {
    const source = 'https://github.com/adoptium/temurin17-binaries/releases/download/jre.tar.gz'
    const f = fixture({ source, archive: true })
    const stop = new Error('stop before archive download')
    f.install.mockRejectedValueOnce(stop)
    await expect(f.run()).rejects.toBe(stop)
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual([f.metadataUrl])
    expect(f.install.mock.calls[0][0].tasks[0]).toMatchObject({
      type: 'files', files: [{ urls: [source], checksum: { algorithm: 'sha256', value: sha('sha256', f.manifest).toUpperCase() } }],
    })
  })

  it.each(['before fetch', 'after response', 'after body', 'during fetch'])('preserves cancellation %s without falling back', async (phase) => {
    const reason = new Error('installation cancelled')
    const f = fixture({ manifestFetch: async () => {
      const response = new Response(f.manifest)
      if (phase === 'after body') {
        response.arrayBuffer = async () => {
          f.controller.abort(reason)
          return Uint8Array.from(f.manifest).buffer
        }
      } else {
        f.controller.abort(reason)
        if (phase === 'during fetch') throw new Error('transport aborted')
      }
      return response
    } })
    if (phase === 'before fetch') f.controller.abort(reason)
    await expect(f.run()).rejects.toBe(reason)
    expect(f.fetch.mock.calls.map(([url]) => url)).toEqual(phase === 'before fetch' ? [] : [f.metadataUrl, mirrored(manifestUrl)])
    expect(f.install).not.toHaveBeenCalled()
    expect(f.activate).not.toHaveBeenCalled()
  })

  it('does not publish a runtime if cancellation arrives when the installer finishes', async () => {
    const f = fixture()
    const install = f.install.getMockImplementation()!
    const reason = new Error('installation cancelled')
    f.install.mockImplementationOnce(async (plan, context) => {
      await install(plan, context)
      f.controller.abort(reason)
    })
    await expect(f.run()).rejects.toBe(reason)
    expect(inspectJava).not.toHaveBeenCalled()
    expect(f.activate).not.toHaveBeenCalled()
    expect(await readdir(join(root, 'jre'))).toEqual([])
  })
})
