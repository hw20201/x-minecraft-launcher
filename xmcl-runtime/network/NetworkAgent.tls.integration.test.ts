import { createServer as createHttpServer, type ServerResponse } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { createServer as createTcpServer } from 'node:net'
import { Agent, Pool, request } from 'undici'
import { expect, test } from 'vitest'
import { NetworkAgent } from './NetworkAgent'
import { createTestNetwork, localTls } from './NetworkAgent.testHelpers'

function createAgent(options: Partial<ConstructorParameters<typeof NetworkAgent>[0]> = {}) {
  return new NetworkAgent({
    userAgent: 'xmcl-local-tls-regression',
    factory: connect => new Agent({ connect, factory: (origin, opts) => new Pool(origin, { ...opts, connections: 1 }) }),
    ...options,
  }, () => {})
}

async function text(agent: NetworkAgent, origin: string) {
  return (await request(origin, { dispatcher: agent, signal: AbortSignal.timeout(3_000) })).body.text()
}

test('direct TLS stays strict even when connector options and proxy opt-in ask to allow self-signed certificates', async () => {
  const network = createTestNetwork()
  const origin = await network.listen(createHttpsServer(localTls, (_req, res) => res.end('secure')), 'https:')
  const agent = createAgent({ requestTls: { rejectUnauthorized: false }, proxyTls: { rejectUnauthorized: false } })
  try {
    await expect(text(agent, origin)).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
    agent.setAllowProxySelfSigned(true)
    await expect(text(agent, origin)).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
    const proxy = await network.proxy()
    await agent.setProxy(new URL(proxy.origin))
    await expect(text(agent, origin)).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
    expect(proxy.connects).toHaveLength(0)
  } finally {
    await agent.close()
    await network.close()
  }
})

test.each([false, true])('HTTP CONNECT via secure proxy=%s rejects by default, allows only opt-in and becomes strict again', async (secure) => {
  const network = createTestNetwork()
  const origin = await network.listen(createHttpsServer(localTls, (_req, res) => res.end('secure')), 'https:')
  const proxy = await network.proxy({ secure })
  const agent = createAgent()
  try {
    await agent.setProxy(new URL(proxy.origin.replace('127.0.0.1', 'localhost')))
    agent.setProxyEnabled(true)
    await expect(text(agent, origin)).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
    expect(proxy.connects.length).toBe(secure ? 0 : 1)
    agent.setAllowProxySelfSigned(true)
    expect(await text(agent, origin)).toBe('secure')
    expect(await text(agent, origin)).toBe('secure')
    expect(proxy.connects.at(-1)).toBe(new URL(origin).host)
    agent.setAllowProxySelfSigned(false)
    await expect(text(agent, origin)).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
    agent.setAllowProxySelfSigned(true)
    expect(await text(agent, origin)).toBe('secure')
    agent.setProxyEnabled(false)
    await expect(text(agent, origin)).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
    agent.setProxyEnabled(true)
    expect(await text(agent, origin)).toBe('secure')
    await agent.setProxy(undefined)
    await expect(text(agent, origin)).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
  } finally {
    await agent.close()
    await network.close()
  }
}, 10_000)

test('strict HTTPS proxy TLS authenticates the proxy hostname separately from the CONNECT authority', async () => {
  const network = createTestNetwork()
  const target = await network.listen(createHttpServer((_req, res) => res.end('through trusted proxy')))
  const proxy = await network.proxy({ secure: true, target })
  const servernames: (string | false)[] = []
  proxy.server.on('secureConnection', socket => servernames.push(socket.servername))
  const agent = createAgent({ proxyTls: { ca: localTls.cert } })
  try {
    await agent.setProxy(new URL(proxy.origin.replace('127.0.0.1', 'localhost')))
    agent.setProxyEnabled(true)
    expect(await text(agent, 'http://target.invalid:8080')).toBe('through trusted proxy')
    expect(proxy.connects).toEqual(['target.invalid:8080'])
    expect(servernames).toEqual(['localhost'])
  } finally {
    await agent.close()
    await network.close()
  }
})

test('an HTTPS proxy hostname mismatch fails promptly instead of retrying CONNECT forever', async () => {
  const network = createTestNetwork()
  const proxy = await network.proxy({ secure: true })
  const agent = createAgent({ proxyTls: { ca: localTls.cert, servername: 'wrong.invalid' } })
  try {
    await agent.setProxy(new URL(proxy.origin))
    agent.setProxyEnabled(true)
    await expect(text(agent, 'http://target.invalid:8080')).rejects.toMatchObject({
      code: 'UND_ERR_PRX_TLS',
      cause: { code: 'ERR_TLS_CERT_ALTNAME_INVALID' },
    })
    expect(proxy.connects).toHaveLength(0)
  } finally {
    await agent.close()
    await network.close()
  }
})

test('non-200 CONNECT responses fail without sending a request through the rejected tunnel', async () => {
  const network = createTestNetwork()
  const proxy = await network.proxy({ status: 407 })
  const agent = createAgent()
  try {
    await agent.setProxy(new URL(proxy.origin))
    agent.setProxyEnabled(true)
    agent.setAllowProxySelfSigned(true)
    await expect(text(agent, 'https://target.invalid:443')).rejects.toMatchObject({ code: 'UND_ERR_ABORTED' })
    expect(proxy.connects).toEqual(['target.invalid:443'])
  } finally {
    await agent.close()
    await network.close()
  }
})

test.each(['direct', 'proxy', 'tunnel'] as const)('connect timeout survives self-signed toggles on the %s TLS layer', async (layer) => {
  const network = createTestNetwork()
  const stalled = await network.listen(createTcpServer(), 'https:')
  const agent = createAgent({ requestTls: { timeout: 10_000 }, proxyTls: { timeout: 10_000 } })
  try {
    if (layer === 'proxy') {
      await agent.setProxy(new URL(stalled))
      agent.setProxyEnabled(true)
    } else if (layer === 'tunnel') {
      const proxy = await network.proxy()
      await agent.setProxy(new URL(proxy.origin))
      agent.setProxyEnabled(true)
    }
    agent.setConnectTimeout(100)
    for (const allow of [true, false]) {
      agent.setAllowProxySelfSigned(allow)
      const origin = layer === 'proxy' ? 'http://target.invalid:8080' : stalled
      await expect(text(agent, origin)).rejects.toMatchObject({ code: 'UND_ERR_CONNECT_TIMEOUT' })
    }
  } finally {
    await agent.close()
    await network.close()
  }
}, 10_000)

test.each(['route', 'tls'] as const)('queued CONNECTs keep their generation during %s changes and close waits for the old requests', async (change) => {
  const network = createTestNetwork()
  let firstResponse: ServerResponse | undefined
  const respond = (req: import('node:http').IncomingMessage, res: ServerResponse) => {
    if (req.url === '/first') {
      firstResponse = res
      res.writeHead(200, { connection: 'close' })
      res.write('first-')
    } else {
      res.end('old route')
    }
  }
  const target = change === 'tls'
    ? await network.listen(createHttpsServer(localTls, respond), 'https:')
    : await network.listen(createHttpServer(respond))
  const otherTarget = await network.listen(createHttpServer((_req, res) => res.end('new route')))
  const oldProxy = await network.proxy()
  const newProxy = await network.proxy({ target: otherTarget })
  const agent = createAgent()
  let oldBody: Promise<string> | undefined
  let queued: Promise<string> | undefined
  try {
    await agent.setProxy(new URL(oldProxy.origin))
    agent.setProxyEnabled(true)
    agent.setAllowProxySelfSigned(true)
    const first = await request(target + '/first', { dispatcher: agent })
    oldBody = first.body.text()
    queued = text(agent, target + '/queued')
    // Attach error observers before changing the route to avoid hiding a race
    // behind an unhandled rejection in the test itself.
    void oldBody.catch(() => {})
    void queued.catch(() => {})
    const oldPool = agent.getClients().get(target)?.dispatcher
    expect(oldPool).toBeInstanceOf(Pool)
    await expect.poll(() => (oldPool as Pool).stats.queued).toBe(1)
    if (change === 'route') {
      await agent.setProxy(new URL(newProxy.origin))
      agent.setConnectTimeout(2_000)
      expect(await text(agent, target + '/new')).toBe('new route')
    } else {
      agent.setAllowProxySelfSigned(false)
      await expect(text(agent, target + '/new')).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' })
    }
    let closed = false
    const closing = agent.close().then(() => { closed = true })
    await Promise.resolve()
    expect(closed).toBe(false)
    firstResponse?.end('done')
    expect(await oldBody).toBe('first-done')
    expect(await queued).toBe('old route')
    await closing
    expect(closed).toBe(true)
    expect(oldProxy.connects.length).toBe(change === 'tls' ? 3 : 2)
    expect((oldPool as Pool).destroyed).toBe(true)
  } finally {
    firstResponse?.end('done')
    await Promise.allSettled([oldBody, queued])
    await agent.close()
    await network.close()
  }
}, 10_000)
