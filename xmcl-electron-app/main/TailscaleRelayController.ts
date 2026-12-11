import { spawn, type ChildProcess } from 'child_process'
import { ensureDir } from 'fs-extra'
import { existsSync } from 'fs'
import { join } from 'path'
import { app, shell, type IpcMain, type WebContents } from 'electron'
import { tailscaleRelayChannels, type TailscaleRelayStatus, type TailscaleRelayTarget } from '../tailscaleRelay'
import { getTrustedTailscaleAuthUrl, isValidTailscaleHost } from './tailscaleRelayValidation'

const STARTUP_TIMEOUT_MS = 5 * 60 * 1000
const STOP_TIMEOUT_MS = 2_000
const MAX_PROTOCOL_LINE_LENGTH = 8 * 1024

interface RelayEvent {
  type: 'auth_required' | 'ready' | 'error'
  url?: string
  message?: string
  port?: number
}

interface ActiveRelay {
  child: ChildProcess
  host: string
  port: number
  localPort?: number
  ready: boolean
  settled: boolean
  authOpened: boolean
  output: string
  timer: NodeJS.Timeout
  readyPromise: Promise<TailscaleRelayStatus>
  resolveReady: (status: TailscaleRelayStatus) => void
  rejectReady: (error: Error) => void
}

export class TailscaleRelayController {
  private readonly owners = new Map<number, WebContents>()
  private readonly terminatingChildren = new Set<Promise<void>>()
  private active: ActiveRelay | undefined
  private generation = 0
  private disposed = false

  constructor(private readonly ipc: IpcMain, private readonly appDataPath: string) {
    ipc.handle(tailscaleRelayChannels.start, async ({ sender, senderFrame }, target: unknown) => {
      this.assertOwner(sender, senderFrame)
      return this.start(target)
    })
    ipc.handle(tailscaleRelayChannels.stop, async ({ sender, senderFrame }) => {
      this.assertOwner(sender, senderFrame)
      await this.stop()
    })
    ipc.handle(tailscaleRelayChannels.status, ({ sender, senderFrame }) => {
      this.assertOwner(sender, senderFrame)
      return this.getStatus()
    })
  }

  attach(sender: WebContents) {
    this.owners.set(sender.id, sender)
  }

  detach(senderId: number) {
    this.owners.delete(senderId)
  }

  async dispose() {
    this.disposed = true
    this.generation++
    this.ipc.removeHandler(tailscaleRelayChannels.start)
    this.ipc.removeHandler(tailscaleRelayChannels.stop)
    this.ipc.removeHandler(tailscaleRelayChannels.status)
    const active = this.active
    const pending = [...this.terminatingChildren]
    if (active) {
      this.active = undefined
      clearTimeout(active.timer)
      if (!active.settled) {
        active.settled = true
        active.rejectReady(new Error('Private network connection was stopped.'))
      }
      pending.push(this.terminateChildTracked(active.child))
    }
    await Promise.allSettled(pending)
  }

  private assertOwner(sender: WebContents, senderFrame: Electron.WebFrameMain | null) {
    if (this.owners.get(sender.id) !== sender || sender.isDestroyed() || senderFrame !== sender.mainFrame) {
      throw new Error('tailscale_relay_forbidden')
    }
  }

  private getStatus(): TailscaleRelayStatus {
    const active = this.active
    if (!active) return { active: false, connecting: false }
    return {
      active: true,
      connecting: !active.ready,
      host: active.host,
      port: active.port,
      localPort: active.localPort,
    }
  }

  private broadcast(channel: string, payload: unknown) {
    for (const [id, sender] of this.owners) {
      if (sender.isDestroyed()) {
        this.owners.delete(id)
        continue
      }
      try {
        sender.send(channel, payload)
      } catch {
        // A window can close between isDestroyed() and send().
      }
    }
  }

  private async start(target: unknown): Promise<TailscaleRelayStatus> {
    if (this.disposed) throw new Error('Tailscale relay is shutting down.')
    const request = target && typeof target === 'object' && !Array.isArray(target)
      ? target as Partial<TailscaleRelayTarget>
      : undefined
    const host = typeof request?.host === 'string' ? request.host.trim() : ''
    const port = request?.port
    if (!isValidTailscaleHost(host)) throw new Error('Enter a valid Tailscale server host name or IP address.')
    if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Enter a valid Minecraft TCP port.')
    }

    const existing = this.active
    if (existing) {
      if (existing.host !== host || existing.port !== port) {
        throw new Error('Stop the active private line before connecting to a different server.')
      }
      return existing.ready ? this.getStatus() : existing.readyPromise
    }

    const executable = this.getExecutablePath()
    if (!existsSync(executable)) {
      throw new Error('This XMCL build does not include the Tailscale relay helper for this platform.')
    }

    const generation = this.generation
    const stateDirectory = join(this.appDataPath, 'tailscale-relay')
    await ensureDir(stateDirectory)
    if (generation !== this.generation) throw new Error('Private network connection was stopped.')
    if (this.terminatingChildren.size > 0) {
      await Promise.allSettled([...this.terminatingChildren])
      if (generation !== this.generation || this.disposed) {
        throw new Error('Private network connection was stopped.')
      }
    }
    const pending = this.active
    if (pending) {
      if (pending.host !== host || pending.port !== port) {
        throw new Error('Stop the active private line before connecting to a different server.')
      }
      return pending.ready ? this.getStatus() : pending.readyPromise
    }

    let resolveReady!: (status: TailscaleRelayStatus) => void
    let rejectReady!: (error: Error) => void
    const readyPromise = new Promise<TailscaleRelayStatus>((resolve, reject) => {
      resolveReady = resolve
      rejectReady = reject
    })
    const child = spawn(executable, [
      '--target-host', host,
      '--target-port', String(port),
      '--state-dir', stateDirectory,
    ], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    const active = {} as ActiveRelay
    Object.assign(active, {
      child,
      host,
      port,
      ready: false,
      settled: false,
      authOpened: false,
      output: '',
      readyPromise,
      resolveReady,
      rejectReady,
      timer: setTimeout(() => this.fail(active, new Error('Tailscale connection timed out. Complete sign-in and server sharing, then try again.')), STARTUP_TIMEOUT_MS),
    })
    this.active = active
    this.broadcast(tailscaleRelayChannels.state, this.getStatus())

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => this.readOutput(active, chunk))
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => console.warn('[XMCL Tailscale relay]', chunk.trim()))
    child.once('error', (error) => this.fail(active, new Error(`Could not start Tailscale relay: ${error.message}`)))
    child.once('exit', (code, signal) => {
      if (this.active !== active) return
      const detail = code === null ? `signal ${signal ?? 'unknown'}` : `exit code ${code}`
      this.fail(active, new Error(`Tailscale relay stopped unexpectedly (${detail}).`), false)
    })

    return readyPromise
  }

  private readOutput(active: ActiveRelay, chunk: string) {
    if (this.active !== active) return
    active.output += chunk
    let lineEnd = active.output.indexOf('\n')
    while (lineEnd >= 0) {
      const rawLine = active.output.slice(0, lineEnd)
      active.output = active.output.slice(lineEnd + 1)
      if (rawLine.length > MAX_PROTOCOL_LINE_LENGTH) {
        this.fail(active, new Error('Tailscale relay sent an oversized protocol message.'))
        return
      }
      const line = rawLine.trim()
      if (line) this.handleEvent(active, line)
      if (this.active !== active) return
      lineEnd = active.output.indexOf('\n')
    }
    if (active.output.length > MAX_PROTOCOL_LINE_LENGTH) {
      this.fail(active, new Error('Tailscale relay sent an oversized protocol message.'))
    }
  }

  private handleEvent(active: ActiveRelay, line: string) {
    let value: unknown
    try {
      value = JSON.parse(line)
    } catch {
      console.warn('[XMCL Tailscale relay] Ignored malformed helper output.')
      return
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      this.fail(active, new Error('Tailscale relay sent an invalid protocol message.'))
      return
    }
    const message = value as RelayEvent
    if (this.active !== active) return

    if (message.type === 'auth_required') {
      const url = getTrustedTailscaleAuthUrl(message.url)
      if (!url) {
        this.fail(active, new Error('Tailscale returned an untrusted sign-in link.'))
        return
      }
      this.broadcast(tailscaleRelayChannels.authRequired, url)
      if (!active.authOpened) {
        active.authOpened = true
        void shell.openExternal(url).catch((error: unknown) => {
          console.warn('[XMCL Tailscale relay] Could not open sign-in page:', error)
        })
      }
      return
    }

    if (message.type === 'ready') {
      const localPort = message.port
      if (typeof localPort !== 'number' || !Number.isInteger(localPort) || localPort < 1 || localPort > 65535) {
        this.fail(active, new Error('Tailscale relay returned an invalid local port.'))
        return
      }
      active.localPort = localPort
      active.ready = true
      clearTimeout(active.timer)
      const status = this.getStatus()
      this.broadcast(tailscaleRelayChannels.state, status)
      if (!active.settled) {
        active.settled = true
        active.resolveReady(status)
      }
      return
    }

    if (message.type === 'error') {
      const detail = typeof message.message === 'string' ? message.message.slice(0, 512) : ''
      this.fail(active, new Error(detail || 'Tailscale relay failed to start.'))
      return
    }
    if (message.type !== 'auth_required' && message.type !== 'ready') {
      console.warn('[XMCL Tailscale relay] Ignored unknown helper event.')
    }
  }

  private fail(active: ActiveRelay, error: Error, terminate = true) {
    if (this.active !== active) return
    this.active = undefined
    clearTimeout(active.timer)
    if (!active.settled) {
      active.settled = true
      active.rejectReady(error)
    }
    this.broadcast(tailscaleRelayChannels.state, { active: false, connecting: false, error: error.message } satisfies TailscaleRelayStatus)
    if (terminate) void this.terminateChildTracked(active.child)
  }

  private async stop() {
    this.generation++
    const active = this.active
    if (!active) return
    this.active = undefined
    clearTimeout(active.timer)
    if (!active.settled) {
      active.settled = true
      active.rejectReady(new Error('Private network connection was stopped.'))
    }
    await this.terminateChildTracked(active.child)
    this.broadcast(tailscaleRelayChannels.state, { active: false, connecting: false } satisfies TailscaleRelayStatus)
  }

  private waitForExit(child: ChildProcess, timeout?: number): Promise<boolean> {
    if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true)
    return new Promise((resolve) => {
      let timer: NodeJS.Timeout | undefined
      const finish = (exited: boolean) => {
        clearTimeout(timer)
        child.removeListener('exit', onExit)
        resolve(exited)
      }
      const onExit = () => finish(true)
      if (timeout !== undefined) timer = setTimeout(() => finish(false), timeout)
      child.once('exit', onExit)
    })
  }

  private terminateChildTracked(child: ChildProcess) {
    const termination = this.terminateChild(child)
    this.terminatingChildren.add(termination)
    void termination.then(
      () => this.terminatingChildren.delete(termination),
      () => this.terminatingChildren.delete(termination),
    )
    return termination
  }

  private async terminateChild(child: ChildProcess) {
    if (child.exitCode !== null || child.signalCode !== null) return
    const exited = this.waitForExit(child, STOP_TIMEOUT_MS)
    child.kill()
    if (await exited) return
    const killed = this.waitForExit(child)
    child.kill('SIGKILL')
    await killed
  }

  private getExecutablePath() {
    const suffix = process.platform === 'win32' ? '.exe' : ''
    const fileName = `xmcl-tailscale-relay${suffix}`
    return app.isPackaged
      ? join(process.resourcesPath, 'tailscale-relay', fileName)
      : join(__dirname, '../build/tailscale-relay', `${process.platform}-${process.arch}`, fileName)
  }

}
