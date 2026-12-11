import { isIP } from 'node:net'

const HOST_LABEL = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/

export function isValidTailscaleHost(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 253 || /[\s\/\\\0]/u.test(value)) return false

  if (isIP(value) === 4) {
    const [first, second] = value.split('.').map(Number)
    return first === 100 && second >= 64 && second <= 127
  }

  if (isIP(value) === 6) {
    return value.toLowerCase().startsWith('fd7a:115c:a1e0:')
  }

  const domain = value.endsWith('.') ? value.slice(0, -1) : value
  return domain.toLowerCase().endsWith('.ts.net') &&
    domain.split('.').every(label => HOST_LABEL.test(label))
}

export function getTrustedTailscaleAuthUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 4096) return undefined
  try {
    const url = new URL(value)
    if (url.origin !== 'https://login.tailscale.com' || url.username || url.password || url.hash) return undefined
    return url.toString()
  } catch {
    return undefined
  }
}
