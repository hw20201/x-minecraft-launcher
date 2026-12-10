import { describe, expect, it, vi } from 'vitest'
import {
  OFFICIAL_API_SET_URL,
  formatLatency,
  getApiSetProbeTargets,
  probeApiSetTargets,
  rankProbeResults,
  type ApiSetProbeResult,
} from './apiSetLatency'

const targets = getApiSetProbeTargets([
  { name: 'bmcl', url: 'https://bmclapi2.bangbang93.com' },
  { name: 'campus', url: 'https://mirror.example.edu' },
])

describe('download source latency helpers', () => {
  describe('getApiSetProbeTargets', () => {
    it('puts the official Mojang source first and one target per api set', () => {
      expect(targets.map((t) => t.id)).toEqual(['official', 'bmcl', 'campus'])
      expect(targets[0].url).toBe(OFFICIAL_API_SET_URL)
      expect(targets[1]).toEqual({ id: 'bmcl', label: 'BMCL', url: 'https://bmclapi2.bangbang93.com' })
    })

    it('uses the given official label', () => {
      expect(getApiSetProbeTargets([], '官方 (Mojang)')[0].label).toBe('官方 (Mojang)')
    })

    it('skips empty and duplicate urls', () => {
      const result = getApiSetProbeTargets([
        { name: 'a', url: '' },
        { name: 'b', url: OFFICIAL_API_SET_URL },
        { name: 'c', url: 'https://hub.example.com' },
        { name: 'd', url: 'https://hub.example.com' },
      ])
      expect(result.map((t) => t.id)).toEqual(['official', 'c'])
    })

    it('tolerates a missing api set list', () => {
      expect(getApiSetProbeTargets(undefined).map((t) => t.id)).toEqual(['official'])
    })
  })

  describe('formatLatency', () => {
    it('formats sub-second latencies in milliseconds', () => {
      expect(formatLatency(45)).toBe('45 ms')
      expect(formatLatency(45.4)).toBe('45 ms')
      expect(formatLatency(999)).toBe('999 ms')
    })

    it('formats a second and above in seconds', () => {
      expect(formatLatency(1000)).toBe('1.0 s')
      expect(formatLatency(1234)).toBe('1.2 s')
    })

    it('returns an empty string for missing or invalid values', () => {
      expect(formatLatency(null)).toBe('')
      expect(formatLatency(undefined)).toBe('')
      expect(formatLatency(Number.NaN)).toBe('')
      expect(formatLatency(Number.POSITIVE_INFINITY)).toBe('')
      expect(formatLatency(-1)).toBe('')
    })
  })

  describe('rankProbeResults', () => {
    const result = (id: string, latency: number | null): ApiSetProbeResult => ({
      id, label: id, url: `https://${id}.example.com`, latency,
    })

    it('sorts reachable sources fastest first and failures last', () => {
      const ranked = rankProbeResults([
        result('slow', 220),
        result('failed-a', null),
        result('fast', 45),
        result('failed-b', null),
        result('medium', 90),
      ])
      expect(ranked.map((r) => r.id)).toEqual(['fast', 'medium', 'slow', 'failed-a', 'failed-b'])
    })

    it('does not mutate the input', () => {
      const input = [result('slow', 220), result('fast', 45)]
      rankProbeResults(input)
      expect(input.map((r) => r.id)).toEqual(['slow', 'fast'])
    })
  })

  describe('probeApiSetTargets', () => {
    it('probes every target in parallel and keeps the target order', async () => {
      const pending = new Map<string, (latency: number) => void>()
      const probe = vi.fn((url: string) => new Promise<number>((resolve) => { pending.set(url, resolve) }))

      const result = probeApiSetTargets(targets, probe)
      // All probes are started before any of them resolves.
      expect(probe).toHaveBeenCalledTimes(targets.length)

      pending.get(targets[0].url)!(120)
      pending.get(targets[1].url)!(45)
      pending.get(targets[2].url)!(90)

      await expect(result).resolves.toEqual([
        { ...targets[0], latency: 120 },
        { ...targets[1], latency: 45 },
        { ...targets[2], latency: 90 },
      ])
    })

    it('turns a rejected probe into a failed result with its error', async () => {
      const probe = vi.fn(async (url: string) => {
        if (url === targets[0].url) throw new Error('timed out after 5000 ms')
        return 45
      })
      const results = await probeApiSetTargets(targets, probe)
      expect(results[0]).toEqual({ ...targets[0], latency: null, error: 'timed out after 5000 ms' })
      expect(results[1].latency).toBe(45)
      expect(results[2].latency).toBe(45)
    })

    it('reads the message of an IPC-serialized error object', async () => {
      // Errors crossing the Electron IPC boundary arrive as plain objects.
      const probe = vi.fn(async () => { throw { message: 'Download source https://x timed out after 5000 ms', name: 'Error' } })
      const results = await probeApiSetTargets(targets.slice(0, 1), probe)
      expect(results[0]).toEqual({
        ...targets[0],
        latency: null,
        error: 'Download source https://x timed out after 5000 ms',
      })
    })

    it('rejects invalid latency values', async () => {
      const probe = vi.fn(async () => Number.NaN)
      const results = await probeApiSetTargets(targets.slice(0, 1), probe)
      expect(results[0].latency).toBeNull()
      expect(results[0].error).toContain('Invalid latency')
    })
  })
})
