import { Settings, SettingSchema, type ReleaseInfo } from '@xmcl/runtime-api'
import type { Dispatcher } from 'undici'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../constant', () => ({ HAS_DEV_SERVER: false }))

import { BaseService, probeLatency } from './BaseService'

function setup() {
  const settings = new Settings()
  const info: ReleaseInfo = {
    name: '0.70.0', body: '', date: '', files: [], newUpdate: true, operation: 'autoupdater',
  }
  const updater = {
    checkUpdateTask: vi.fn(async () => info),
    downloadUpdate: vi.fn(async () => {}),
  }
  const task = { controller: new AbortController(), wrap: async (promise: Promise<void>) => promise }
  const service = Object.create(BaseService.prototype) as BaseService
  Object.assign(service, {
    app: { updater },
    getSettings: async () => settings,
    tasks: { create: () => task },
    log: vi.fn(),
    warn: vi.fn(),
  })
  return { service, settings, info, updater, task }
}

describe('launcher update state', () => {
  it('publishes runtime-only capability before returning settings and clears it for legacy adapters', async () => {
    const { service, settings, updater } = setup()
    const capability = { automatic: false, reason: 'not-implemented' } as const
    Object.assign(service, { app: { updater: { ...updater, capability }, registry: { get: async () => settings } } })
    expect(await BaseService.prototype.getSettings.call(service)).toBe(settings)
    expect(settings.updateCapability).toEqual(capability)
    expect(SettingSchema.parse(settings)).not.toHaveProperty('updateCapability')
    expect(settings.updateInfo).toBeNull()
    Object.assign(service, { app: { updater, registry: { get: async () => settings } } })
    await BaseService.prototype.getSettings.call(service)
    expect(settings.updateCapability).toBeUndefined()
  })

  it('contains background check failures and logs them without fabricating update state', async () => {
    const { service, settings, updater } = setup()
    const error = new Error('Automatic updates are not implemented for this host')
    error.name = 'UnsupportedUpdateError'
    updater.checkUpdateTask.mockRejectedValue(error)
    const before = { info: settings.updateInfo, status: settings.updateStatus }
    await expect(service.checkUpdateInBackground()).resolves.toBeUndefined()
    expect(service.warn).toHaveBeenCalledWith(error)
    expect(settings.updateInfo).toBe(before.info)
    expect(settings.updateStatus).toBe(before.status)
    // A later explicit user action must still reach the existing error handler.
    await expect(service.checkUpdate()).rejects.toBe(error)
    expect(error.name).toBe('UnsupportedUpdateError')
  })

  it('contains network errors during startup while preserving explicit check rejection', async () => {
    const { service, updater } = setup()
    updater.checkUpdateTask.mockRejectedValue(new Error('Network unavailable'))
    await expect(service.checkUpdateInBackground()).resolves.toBeUndefined()
    await expect(service.checkUpdate()).rejects.toMatchObject({ name: 'CheckUpdateError' })
  })

  it('preserves a ready update when the updater returns the same verified release', async () => {
    const { service, settings, info } = setup()
    settings.updateInfoSet(info)
    settings.updateStatusSet('ready')
    await service.checkUpdate()
    expect(settings.updateStatus).toBe('ready')
  })

  it('clears a stale update when the selected channel has no new version', async () => {
    const { service, settings, updater, info } = setup()
    settings.updateInfoSet(info)
    settings.updateStatusSet('ready')
    updater.checkUpdateTask.mockResolvedValue({ ...info, newUpdate: false })
    await service.checkUpdate()
    expect(settings.updateStatus).toBe('none')
  })

  it('marks newly discovered metadata pending', async () => {
    const { service, settings } = setup()
    await service.checkUpdate()
    expect(settings.updateStatus).toBe('pending')
  })

  it('forwards cancellation to the updater and does not mark a failed download ready', async () => {
    const { service, settings, info, updater, task } = setup()
    settings.updateInfoSet(info)
    settings.updateStatusSet('pending')
    updater.downloadUpdate.mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
    await expect(service.downloadUpdate()).rejects.toThrow('Cancelled')
    expect(updater.downloadUpdate).toHaveBeenCalledWith(info, {
      tracker: expect.any(Function), abortSignal: task.controller.signal,
    })
    expect(settings.updateStatus).toBe('pending')
  })

  it('rejects a swallowed cancellation before completing the task and allows retry', async () => {
    const { service, settings, info, updater, task } = setup()
    settings.updateInfoSet(info)
    settings.updateStatusSet('pending')
    updater.downloadUpdate.mockImplementationOnce(async () => {
      task.controller.abort(new DOMException('Cancelled', 'AbortError'))
    })
    const wrap = vi.spyOn(task, 'wrap')
    await expect(service.downloadUpdate()).rejects.toThrow('Cancelled')
    await expect(wrap.mock.results[0].value).rejects.toThrow('Cancelled')
    expect(settings.updateStatus).toBe('pending')

    task.controller = new AbortController()
    await service.downloadUpdate()
    expect(settings.updateStatus).toBe('ready')
  })
})

describe('download source latency probe', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('rejects non-http(s) urls without fetching', async () => {
    const fetchMock = vi.fn()
    await expect(probeLatency('ftp://example.com', { fetch: fetchMock as any }))
      .rejects.toThrow('Unsupported download source URL protocol "ftp:"')
    await expect(probeLatency('not a url', { fetch: fetchMock as any }))
      .rejects.toThrow('Invalid download source URL')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('measures the time to the response headers and cancels the body', async () => {
    const cancel = vi.fn(async () => {})
    let signal: AbortSignal | undefined
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined
      // Any HTTP response counts as reachable, even a 404.
      return { status: 404, body: { cancel } } as any
    })
    const clock = [100, 145]
    const latency = await probeLatency('https://example.com', {
      fetch: fetchMock as any,
      now: () => clock.shift() ?? 145,
    })
    expect(latency).toBe(45)
    expect(fetchMock).toHaveBeenCalledWith('https://example.com', expect.objectContaining({ method: 'GET' }))
    expect(cancel).toHaveBeenCalledTimes(1)
    // The success path releases the body instead of aborting the request.
    expect(signal?.aborted).toBe(false)
  })

  it.each([502, 429, 403])('rejects HTTP %i as an unreachable download source', async (status) => {
    const cancel = vi.fn(async () => {})
    const fetchMock = vi.fn(async () => ({ status, body: { cancel } }) as any)
    await expect(probeLatency('https://example.com', { fetch: fetchMock as any }))
      .rejects.toThrow(`Download source https://example.com responded with HTTP ${status}`)
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('treats HTTP 404 as reachable and still cancels the body', async () => {
    const cancel = vi.fn(async () => {})
    const fetchMock = vi.fn(async () => ({ status: 404, body: { cancel } }) as any)
    const clock = [10, 42]
    await expect(probeLatency('https://example.com', {
      fetch: fetchMock as any,
      now: () => clock.shift() ?? 42,
    })).resolves.toBe(32)
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('times out with a clear message when the request hangs', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    }))
    const pending = probeLatency('https://slow.example.com', { fetch: fetchMock as any, timeout: 5000 })
    const assertion = expect(pending).rejects.toThrow('timed out after 5000 ms')
    await vi.advanceTimersByTimeAsync(5000)
    await assertion
    expect(vi.getTimerCount()).toBe(0)
  })

  it('wraps network errors with the download source name', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('getaddrinfo ENOTFOUND')
    })
    await expect(probeLatency('https://down.example.com', { fetch: fetchMock as any }))
      .rejects.toThrow('Failed to reach download source https://down.example.com: getaddrinfo ENOTFOUND')
  })

  it('clears its timeout once the probe settles', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(async () => ({ status: 200, body: null }) as any)
    await expect(probeLatency('https://fast.example.com', { fetch: fetchMock as any })).resolves.toBeTypeOf('number')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('forwards the dispatcher to the fetch so the request honors its proxy', async () => {
    const dispatcher = { dispatch: vi.fn() } as unknown as Dispatcher
    const fetchMock = vi.fn(async () => ({ status: 200, body: null }) as any)
    await probeLatency('https://example.com', { fetch: fetchMock as any, dispatcher })
    expect(fetchMock).toHaveBeenCalledWith('https://example.com', expect.objectContaining({ dispatcher }))
  })

  it('probes through the launcher network dispatcher', async () => {
    const dispatcher = { dispatch: vi.fn() } as unknown as Dispatcher
    const fetchMock = vi.fn(async () => ({ status: 200, body: null }) as any)
    vi.stubGlobal('fetch', fetchMock)
    try {
      const { service } = setup()
      Object.assign(service, { app: { registry: { get: async () => ({ dispatcher }) } } })
      await expect(service.probeApiSetLatency('https://example.com')).resolves.toBeTypeOf('number')
      expect(fetchMock).toHaveBeenCalledWith('https://example.com', expect.objectContaining({ dispatcher }))
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
