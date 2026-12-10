import { once } from 'node:events'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request } from 'undici'
import { expect, test, vi } from 'vitest'
import { ObjectFactory } from '../app/objectRegistry'
import { kFlights } from '../infra'
import { kSettings } from '../settings'
import { kNetworkInterface } from './networkInterface'
import { pluginNetworkInterface } from './pluginNetworkInterface'
import { createTestNetwork, localTls } from './NetworkAgent.testHelpers'

// This plugin registers the downloader by key; it does not instantiate the service graph.
vi.mock('~/install/InstallManifestService', () => ({ kInstallFileDownloader: Symbol('InstallFileDownloader') }))

async function setupPlugin(root: string, options: {
  maxSockets?: number
  mirror?: string
  proxy?: string
} = {}) {
  const callbacks = new Map<string, (value?: number) => void>()
  const disposers: Array<() => unknown> = []
  const state = {
    maxSockets: options.maxSockets ?? 24,
    httpProxy: options.proxy ?? '',
    httpProxyEnabled: Boolean(options.proxy),
    apiSets: options.mirror ? [{ name: 'loopback-mirror', url: options.mirror }] : [],
    subscribe: (event: string, callback: (value?: number) => void) => callbacks.set(event, callback),
  }
  const registry = new ObjectFactory()
    .register(kSettings, state as never)
    .register(kFlights, { downloadSnapshot: false } as never)
  pluginNetworkInterface({
    appDataPath: root,
    userAgent: 'xmcl-pool-regression',
    registry,
    registryDisposer: (dispose: () => unknown) => disposers.push(dispose),
    getLogger: () => ({ log: vi.fn(), warn: vi.fn() }),
    setProxy: vi.fn(),
    emit: vi.fn(),
  } as never, {} as never)
  const network = await registry.get(kNetworkInterface)
  return {
    state, callbacks, network,
    async close() {
      await network.dispatcher.close()
      await Promise.all(disposers.map(dispose => dispose()))
    },
  }
}

test('configured mirror pools honor initial and changed socket limits while old requests drain', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'xmcl-network-pool-')))
  const phases = new Map<string, { received: number; released: boolean; responses: ServerResponse[] }>()
  const phase = (name: string) => {
    let current = phases.get(name)
    if (!current) {
      current = { received: 0, released: false, responses: [] }
      phases.set(name, current)
    }
    return current
  }
  const release = (name: string) => {
    const current = phase(name)
    current.released = true
    for (const response of current.responses.splice(0)) response.end(name)
  }
  const server = createServer((req, res) => {
    const name = req.url ?? '/'
    const current = phase(name)
    current.received++
    if (current.released) res.end(name)
    else current.responses.push(res)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing loopback address')
  const origin = `http://127.0.0.1:${address.port}`
  const plugin = await setupPlugin(root, { mirror: origin })
  const { state, callbacks, network } = plugin
  const controller = new AbortController()
  const batches: Array<Promise<string[]>> = []
  const batch = (name: string, count: number) => {
    const result = Promise.all(Array.from({ length: count }, async () => {
      const response = await request(origin + name, { dispatcher: network.dispatcher, signal: controller.signal })
      return response.body.text()
    }))
    void result.catch(() => {})
    batches.push(result)
    return result
  }
  const waitFor = (name: string, count: number) => vi.waitFor(() => {
    expect(phase(name).received).toBe(count)
  }, { timeout: 3000, interval: 10 })
  try {
    // Use a configured mirror host: the previous implementation silently capped it at 16.
    const initial = batch('/initial', 24)
    await waitFor('/initial', 24)
    expect(network.getNetworkStatus().pools[origin].running).toBe(24)

    state.maxSockets = 32
    callbacks.get('maxSocketsSet')!(32)
    const increased = batch('/increased', 32)
    await waitFor('/increased', 32)
    expect(network.getNetworkStatus().pools[origin].running).toBe(32)
    // The new generation works while all 24 original responses are still held open.
    release('/initial')
    release('/increased')
    expect(await initial).toEqual(Array(24).fill('/initial'))
    expect(await increased).toEqual(Array(32).fill('/increased'))

    state.maxSockets = 3
    callbacks.get('maxSocketsSet')!(3)
    const reduced = batch('/reduced', 6)
    await waitFor('/reduced', 3)
    const pool = network.getNetworkStatus().pools[origin]
    expect(pool.running).toBe(3)
    expect(pool.pending).toBe(3)
    release('/reduced')
    expect(await reduced).toEqual(Array(6).fill('/reduced'))
    expect(phase('/reduced').received).toBe(6)
  } finally {
    controller.abort()
    for (const name of phases.keys()) release(name)
    server.closeAllConnections()
    await Promise.allSettled(batches)
    await plugin.close()
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    await rm(root, { recursive: true, force: true })
  }
}, 15_000)

test('the environment opt-in relaxes TLS only for an enabled explicit proxy', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'xmcl-network-pool-')))
  const local = createTestNetwork()
  const target = await local.listen(createHttpsServer(localTls, (_req, res) => res.end('verified through proxy')), 'https:')
  const proxy = await local.proxy({ secure: true, target })
  vi.stubEnv('XMCL_ALLOW_INSECURE_PROXY', undefined)
  const plugin = await setupPlugin(root, { proxy: proxy.origin })
  const fetchTarget = async () => {
    const response = await request(target, { dispatcher: plugin.network.dispatcher, signal: AbortSignal.timeout(3000) })
    return response.body.text()
  }
  try {
    await expect(fetchTarget()).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })

    vi.stubEnv('XMCL_ALLOW_INSECURE_PROXY', '1')
    plugin.callbacks.get('httpProxySet')!()
    expect(await fetchTarget()).toBe('verified through proxy')

    vi.stubEnv('XMCL_ALLOW_INSECURE_PROXY', undefined)
    plugin.callbacks.get('httpProxySet')!()
    await expect(fetchTarget()).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })

    vi.stubEnv('XMCL_ALLOW_INSECURE_PROXY', '1')
    plugin.state.httpProxyEnabled = false
    plugin.callbacks.get('httpProxyEnabledSet')!()
    await expect(fetchTarget()).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
  } finally {
    await plugin.close()
    await local.close()
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  }
}, 15_000)
