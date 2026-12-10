import { describe, expect, it, vi } from 'vitest'
import { MirrorConcurrencyGovernor, MirrorStatusHandler } from './MirrorConcurrencyGovernor'

const ORIGIN = 'https://mirror.test:8443'

function clock(start = 1_000) {
  let now = start
  return {
    now: () => now,
    advance(ms: number) {
      now += ms
    },
  }
}

describe('MirrorConcurrencyGovernor', () => {
  it('starts every origin at the default cap of 16', () => {
    const g = new MirrorConcurrencyGovernor()
    expect(g.get(ORIGIN)).toBe(16)
    expect(g.get('https://other.test')).toBe(16)
  })

  it('halves the cap on 429 and never goes below the floor', () => {
    const g = new MirrorConcurrencyGovernor()
    g.onStatus(ORIGIN, 429)
    expect(g.get(ORIGIN)).toBe(8)
    g.onStatus(ORIGIN, 429)
    expect(g.get(ORIGIN)).toBe(4)
    g.onStatus(ORIGIN, 429)
    g.onStatus(ORIGIN, 429)
    expect(g.get(ORIGIN)).toBe(4)
  })

  it('keeps the cap per origin', () => {
    const g = new MirrorConcurrencyGovernor()
    g.onStatus(ORIGIN, 429)
    expect(g.get(ORIGIN)).toBe(8)
    expect(g.get('https://other.test')).toBe(16)
  })

  it('treats different spellings of the same origin as one key', () => {
    const g = new MirrorConcurrencyGovernor()
    g.onStatus('https://MIRROR.test:8443/', 429)
    expect(g.get('https://mirror.test:8443')).toBe(8)
  })

  it('recovers one connection per success only after the recovery window', () => {
    const c = clock()
    const g = new MirrorConcurrencyGovernor({ now: c.now })
    g.onStatus(ORIGIN, 429) // cap 8, penalized at t=1000
    c.advance(59_999)
    g.onStatus(ORIGIN, 200)
    expect(g.get(ORIGIN)).toBe(8)
    c.advance(1)
    g.onStatus(ORIGIN, 204)
    expect(g.get(ORIGIN)).toBe(9)
    g.onStatus(ORIGIN, 200)
    expect(g.get(ORIGIN)).toBe(10)
  })

  it('never recovers above the initial cap', () => {
    const c = clock()
    const g = new MirrorConcurrencyGovernor({ now: c.now })
    g.onStatus(ORIGIN, 429)
    c.advance(120_000)
    for (let i = 0; i < 50; i++) g.onStatus(ORIGIN, 200)
    expect(g.get(ORIGIN)).toBe(16)
  })

  it('a new 429 restarts the penalty window', () => {
    const c = clock()
    const g = new MirrorConcurrencyGovernor({ now: c.now })
    g.onStatus(ORIGIN, 429)
    c.advance(90_000)
    g.onStatus(ORIGIN, 429) // 8 -> 4, penalized again
    c.advance(59_000)
    g.onStatus(ORIGIN, 200)
    expect(g.get(ORIGIN)).toBe(4)
    c.advance(1_000)
    g.onStatus(ORIGIN, 200)
    expect(g.get(ORIGIN)).toBe(5)
  })

  it('does not recover on error statuses or without a prior penalty', () => {
    const c = clock()
    const g = new MirrorConcurrencyGovernor({ now: c.now })
    c.advance(120_000)
    g.onStatus(ORIGIN, 200) // no penalty yet -> no-op
    expect(g.get(ORIGIN)).toBe(16)
    g.onStatus(ORIGIN, 429)
    c.advance(120_000)
    g.onStatus(ORIGIN, 503)
    g.onStatus(ORIGIN, 404)
    expect(g.get(ORIGIN)).toBe(8)
  })

  it('honors custom initial, floor and recoverAfterMs', () => {
    const c = clock()
    const g = new MirrorConcurrencyGovernor({
      initial: 10,
      floor: 2,
      recoverAfterMs: 1_000,
      now: c.now,
    })
    g.onStatus(ORIGIN, 429)
    expect(g.get(ORIGIN)).toBe(5)
    g.onStatus(ORIGIN, 429)
    expect(g.get(ORIGIN)).toBe(2)
    c.advance(1_000)
    g.onStatus(ORIGIN, 200)
    expect(g.get(ORIGIN)).toBe(3)
  })

  it('clamps a floor above the initial cap down to the initial cap', () => {
    const g = new MirrorConcurrencyGovernor({ initial: 2, floor: 8 })
    g.onStatus(ORIGIN, 429)
    // Floor cannot exceed initial: the cap stays 2 instead of growing to 8.
    expect(g.get(ORIGIN)).toBe(2)
  })
})

describe('MirrorStatusHandler', () => {
  function run(status: number) {
    const onStatus = vi.fn()
    const downstream = vi.fn()
    // onRequestStart marks a new-style handler; the runtime DecoratorHandler
    // forwards the new handler API only for those (legacy handlers get the
    // onHeaders bridge instead).
    const handler = new MirrorStatusHandler(
      { onRequestStart() {}, onResponseStart: downstream },
      onStatus,
    )
    handler.onResponseStart({} as any, status, {})
    return { onStatus, downstream }
  }

  it('reports the response status and still forwards the response', () => {
    const { onStatus, downstream } = run(429)
    expect(onStatus).toHaveBeenCalledWith(429)
    const [controller, status, headers] = downstream.mock.calls[0]
    expect(controller).toEqual({})
    expect(status).toBe(429)
    expect(headers).toEqual({})
    expect(downstream).toHaveBeenCalledOnce()
  })

  it('swallows a governor error so the download is not broken', () => {
    const downstream = vi.fn()
    const handler = new MirrorStatusHandler(
      { onRequestStart() {}, onResponseStart: downstream },
      () => {
        throw new Error('governor boom')
      },
    )
    expect(() => handler.onResponseStart({} as any, 200, {})).not.toThrow()
    expect(downstream).toHaveBeenCalled()
  })
})
