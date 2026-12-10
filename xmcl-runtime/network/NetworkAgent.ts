import { isIP, Socket } from 'net'
import { setTimeout as timeout } from 'timers/promises'
import {
  Agent,
  Client,
  Dispatcher,
  Pool,
  buildConnector,
  errors,
  util
} from 'undici'
import { kClients } from 'undici/lib/core/symbols'

type DispatchHandlers = Dispatcher.DispatchHandler
const { InvalidArgumentError, RequestAbortedError } = errors

function defaultProtocolPort(protocol: string) {
  return protocol === 'https:' ? 443 : 80
}

/**
 * Implement mutable proxy
 */
export class NetworkAgent extends Dispatcher {
  agent: Agent
  private createAgent: () => Agent

  private isProxyEnabled = false
  private proxyUri?: URL
  private proxyHeader?: Record<string, string>
  private allowProxySelfSigned = false
  private connectTimeout?: number
  private proxyClients = new Map<Agent, Client | undefined>()
  private closingAgents = new Map<Agent, Promise<void>>()
  private closePromise?: Promise<void>

  private requestTls?: buildConnector.BuildOptions
  private proxyTls?: buildConnector.BuildOptions

  #dispatcher: Dispatcher
  #userAgent: string
  #activated = false

  setProxy(uri?: URL, auth?: string): Promise<void> {
    const header = auth ? { 'proxy-authorization': `Basic ${auth}` } : undefined
    if (uri?.href === this.proxyUri?.href && header?.['proxy-authorization'] === this.proxyHeader?.['proxy-authorization']) {
      return Promise.resolve()
    }
    this.proxyUri = uri ? new URL(uri.href) : undefined
    this.proxyHeader = header
    if (this.isProxyEnabled) this.refreshAgent()
    return Promise.resolve()
  }

  setProxyEnabled(enabled: boolean) {
    if (this.isProxyEnabled === enabled) return
    this.isProxyEnabled = enabled
    if (this.proxyUri) this.refreshAgent()
  }

  setAllowProxySelfSigned(allow: boolean) {
    if (this.allowProxySelfSigned === allow) return
    this.allowProxySelfSigned = allow
    if (this.isProxyEnabled && this.proxyUri) this.refreshAgent()
  }

  refreshPools() {
    this.refreshAgent()
  }

  setConnectTimeout(timeout: number) {
    if (this.connectTimeout === timeout) return
    this.connectTimeout = timeout
    this.refreshAgent()
  }

  constructor(
    opts: {
      userAgent: string
      factory: (connect: buildConnector.connector) => Agent
      requestTls?: buildConnector.BuildOptions
      proxyTls?: buildConnector.BuildOptions
    },
    private onActivityChanged: (active: boolean) => void,
  ) {
    super()

    this.#userAgent = opts.userAgent
    this.requestTls = opts.requestTls
    this.proxyTls = opts.proxyTls

    this.createAgent = () => {
      // A generation owns its route and connectors until all its requests drain.
      // In particular, queued CONNECTs must never use a replacement proxy client.
      const timeoutOptions = this.connectTimeout === undefined ? {} : { timeout: this.connectTimeout }
      const directConnect = buildConnector({ ...this.requestTls, ...timeoutOptions, rejectUnauthorized: true })
      const proxyUri = this.isProxyEnabled ? this.proxyUri : undefined
      const allowSelfSigned = Boolean(proxyUri && this.allowProxySelfSigned)
      const proxyConnect = buildConnector({ ...this.proxyTls, ...timeoutOptions, rejectUnauthorized: !allowSelfSigned })
      const configuredProxyServername = this.proxyTls && 'servername' in this.proxyTls ? this.proxyTls.servername : undefined
      const proxyHostname = proxyUri?.hostname.replace(/^\[|\]$/g, '')
      const proxyServername = configuredProxyServername || (proxyHostname && !isIP(proxyHostname) ? proxyHostname : undefined)
      const proxyClient = proxyUri ? new Client(proxyUri, {
        // The CONNECT Host is the target. Authenticate the HTTPS proxy using
        // its own hostname, and leave SNI unset for IP addresses.
        connect: (options, callback) => proxyConnect({ ...options, servername: proxyServername }, (error, socket) => {
          if (error) {
            // Undici's hostname-mismatch retry logic belongs to the target.
            // Convert proxy failures before its internal Client can retry them.
            callback('code' in error && error.code === 'ERR_TLS_CERT_ALTNAME_INVALID'
              ? new errors.SecureProxyConnectionError(error)
              : error, null)
          } else {
            callback(null, socket)
          }
        }),
      }) : undefined
      const tunnelConnect = allowSelfSigned
        ? buildConnector({ ...this.requestTls, ...timeoutOptions, rejectUnauthorized: false })
        : directConnect
      const proxyHeader = this.proxyHeader

      const connect: buildConnector.connector = async (options, callback) => {
        if (!proxyClient) {
          directConnect(options, callback)
          return
        }
        const hostname = options.hostname.includes(':') ? `[${options.hostname}]` : options.hostname
        const authority = `${hostname}:${options.port || defaultProtocolPort(options.protocol)}`
        try {
          const connectOptions = {
            path: authority,
            headers: { ...proxyHeader, host: authority },
          }
          const { socket, statusCode } = await proxyClient.connect(connectOptions)
          if (statusCode !== 200) {
            socket.on('error', () => {}).destroy()
            callback(new RequestAbortedError('Proxy response !== 200 when HTTP Tunneling'), null)
            return
          }
          if (options.protocol !== 'https:') {
            callback(null, socket as Socket)
            return
          }
          tunnelConnect({ ...options, httpSocket: socket as Socket }, callback)
        } catch (error) {
          callback(error as Error, null)
        }
      }

      const agent = opts.factory(connect)
      this.proxyClients.set(agent, proxyClient)
      agent.on('connect', () => {
        if (agent === this.agent && !this.#activated) {
          this.#activated = true
          this.onActivityChanged(true)
        }
      })
      agent.on('drain', (url) => {
        setTimeout(() => {
          if (agent === this.agent) this.#cleanup(url)
        }, 60_000).unref()
      })
      return agent
    }
    this.agent = this.createAgent()
    this.#dispatcher = this.agent
  }

  private closeAgent(agent: Agent) {
    const existing = this.closingAgents.get(agent)
    if (existing) return existing
    const proxyClient = this.proxyClients.get(agent)
    const closing = (async () => {
      try {
        await agent.close()
      } finally {
        // Keep the proxy client alive for CONNECTs needed by queued requests.
        await proxyClient?.close()
      }
    })().finally(() => {
      this.proxyClients.delete(agent)
      this.closingAgents.delete(agent)
    })
    this.closingAgents.set(agent, closing)
    return closing
  }

  private refreshAgent() {
    if (this.closePromise) return
    // Existing keep-alive sockets retain their original route. Drain them
    // without interrupting downloads, and submit new requests to fresh pools.
    const previous = this.agent
    this.agent = this.createAgent()
    this.#dispatcher = this.agent
    void this.closeAgent(previous).catch(() => {})
  }

  #cleanup(url: URL) {
    const clients = this.getClients()
    const dispatcher = clients.get(url.origin)?.dispatcher
    if (dispatcher instanceof Pool) {
      const stats = dispatcher?.stats
      if (
        !stats?.connected &&
        !stats?.pending &&
        !stats?.running &&
        !stats?.queued &&
        !stats?.free
      ) {
        dispatcher?.close()
        clients.delete(url.origin)
      }
    } else {
      // @ts-ignore
      const running = dispatcher?.[kRunning]

      if (typeof running === 'number' && running === 0) {
        dispatcher?.close()
        clients.delete(url.origin)
      }
    }
    if (clients.size === 0 && this.#activated) {
      this.#activated = false
      this.onActivityChanged(false)
    }
  }

  async destroyClient(origin: string) {
    const clients = this.getClients()
    const client = clients.get(origin)
    await Promise.race([
      client?.dispatcher?.close().then(() => true),
      timeout(500).then(() => false),
    ]).then((closed) => {
      if (!closed) return client?.dispatcher?.destroy()
    })
    clients.delete(origin)
  }

  getClients() {
    // @ts-ignore
    const clients = this.agent[kClients] as Map<string, { dispatcher: Dispatcher }>
    if (clients.size === 0 && this.#activated) {
      this.#activated = false
      this.onActivityChanged(false)
    }
    return clients
  }

  close() {
    this.closePromise ??= Promise.all([...this.proxyClients.keys()].map(agent => this.closeAgent(agent))).then(() => {})
    return this.closePromise
  }

  dispatch(opts: Agent.DispatchOptions, handler: DispatchHandlers) {
    // const { host } = new URL(opts.origin as string)
    const headers = opts.headers
      ? opts.headers instanceof Array
        ? util.parseHeaders(opts.headers as any)
        : (opts.headers as any)
      : {}
    if (!headers['user-agent']) {
      headers['user-agent'] = this.#userAgent
    }

    throwIfProxyAuthIsSent(headers)

    return this.#dispatcher.dispatch(
      {
        ...opts,
        method: opts.method,
        headers,
      },
      handler,
    )
  }
}

/**
 * Previous versions of ProxyAgent suggests the Proxy-Authorization in request headers
 * Nevertheless, it was changed and to avoid a security vulnerability by end users
 * this check was created.
 * It should be removed in the next major version for performance reasons
 */
function throwIfProxyAuthIsSent(headers: Record<string, any>) {
  const existProxyAuth =
    headers && Object.keys(headers).find((key) => key.toLowerCase() === 'proxy-authorization')
  if (existProxyAuth) {
    throw new InvalidArgumentError('Proxy-Authorization should be sent in ProxyAgent constructor')
  }
}
