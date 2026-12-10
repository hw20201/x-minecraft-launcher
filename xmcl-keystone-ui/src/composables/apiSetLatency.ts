/**
 * Pure helpers behind the download-source latency test in the network settings.
 *
 * The actual network probe runs in the main process (`BaseService.probeApiSetLatency`)
 * because the renderer cannot fetch arbitrary mirror hosts (CORS). Everything here
 * is side-effect free so it can be unit tested without a DOM or a real network.
 */

/** The official Mojang endpoint used by the launcher for metadata downloads. */
export const OFFICIAL_API_SET_URL = 'https://launchermeta.mojang.com'

export interface ApiSetProbeTarget {
  /** Stable key: `official` or the api set name. */
  id: string
  /** Human readable label shown next to the latency. */
  label: string
  url: string
}

export interface ApiSetProbeResult extends ApiSetProbeTarget {
  /** Round trip to the response headers in ms, or null when the probe failed. */
  latency: number | null
  /** Failure reason when `latency` is null. */
  error?: string
}

/**
 * Build the list of sources to probe: the official Mojang source plus every
 * configured api set. Entries without a url and duplicate urls are skipped so a
 * single host is never probed twice.
 */
export function getApiSetProbeTargets(
  apiSets: readonly { name: string; url: string }[] | null | undefined,
  officialLabel = 'Mojang',
): ApiSetProbeTarget[] {
  const targets: ApiSetProbeTarget[] = [
    { id: 'official', label: officialLabel, url: OFFICIAL_API_SET_URL },
  ]
  const seen = new Set<string>([OFFICIAL_API_SET_URL])
  for (const apiSet of apiSets ?? []) {
    if (!apiSet || typeof apiSet.url !== 'string' || apiSet.url.length === 0) continue
    if (seen.has(apiSet.url)) continue
    seen.add(apiSet.url)
    targets.push({
      id: apiSet.name,
      label: (apiSet.name ?? '').toString().toUpperCase(),
      url: apiSet.url,
    })
  }
  return targets
}

/**
 * Format a latency for display: `45 ms` below a second, `1.2 s` above.
 * Returns an empty string for missing/invalid values.
 */
export function formatLatency(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return ''
  const rounded = Math.round(ms)
  if (rounded < 1000) return `${rounded} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

/**
 * Rank probe results fastest first. Failed probes go last and keep their
 * relative order. Never mutates the input array.
 */
export function rankProbeResults(results: readonly ApiSetProbeResult[]): ApiSetProbeResult[] {
  return results
    .map((result, index) => ({ result, index }))
    .sort((a, b) => {
      const aFailed = a.result.latency === null
      const bFailed = b.result.latency === null
      if (aFailed !== bFailed) return aFailed ? 1 : -1
      if (aFailed) return a.index - b.index
      return (a.result.latency as number) - (b.result.latency as number) || a.index - b.index
    })
    .map(({ result }) => result)
}

/**
 * Turn a rejected probe into a readable message. Errors crossing the Electron
 * IPC boundary are plain objects rather than `Error` instances, so their
 * `message` field must be read explicitly instead of stringifying the object.
 */
export function describeProbeError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
    try {
      return JSON.stringify(error)
    } catch {
      // Circular or otherwise unserializable; fall through to String().
    }
  }
  return String(error)
}

/**
 * Probe every target in parallel, converting a rejection into a failed result
 * instead of failing the whole batch. Results keep the target order.
 */
export async function probeApiSetTargets(
  targets: readonly ApiSetProbeTarget[],
  probe: (url: string) => Promise<number>,
): Promise<ApiSetProbeResult[]> {
  return Promise.all(targets.map(async (target) => {
    try {
      const latency = await probe(target.url)
      if (typeof latency !== 'number' || !Number.isFinite(latency) || latency < 0) {
        return { ...target, latency: null, error: `Invalid latency: ${String(latency)}` }
      }
      return { ...target, latency }
    } catch (error) {
      return {
        ...target,
        latency: null,
        error: describeProbeError(error),
      }
    }
  }))
}
