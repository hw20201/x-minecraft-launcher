import { describe, expect, it } from 'vitest'
import { getTrustedTailscaleAuthUrl, isValidTailscaleHost } from './tailscaleRelayValidation'

describe('Tailscale relay target validation', () => {
  it.each([
    'player.tailnet.ts.net',
    'server-1.tailnet.ts.net.',
    '100.64.0.1',
    '100.127.255.254',
    'fd7a:115c:a1e0::1',
    'fd7a:115c:a1e0:0:0:0:0:1',
  ])('accepts a tailnet target: %s', (host) => {
    expect(isValidTailscaleHost(host)).toBe(true)
  })

  it.each([
    '',
    '127.0.0.1',
    '100.63.255.255',
    '100.128.0.1',
    '2001:db8::1',
    'fd7a:115c:a1e1::1',
    'player.ts.net.attacker.example',
    'player.ts.net:25565',
    'player..ts.net',
    'bad host.ts.net',
  ])('rejects a non-tailnet target: %s', (host) => {
    expect(isValidTailscaleHost(host)).toBe(false)
  })

  it('rejects non-string IPC values', () => {
    expect(isValidTailscaleHost(null)).toBe(false)
    expect(isValidTailscaleHost({ host: '100.64.0.1' })).toBe(false)
  })
})

describe('Tailscale authorization URL validation', () => {
  it('accepts a URL on the official HTTPS origin', () => {
    expect(getTrustedTailscaleAuthUrl('https://login.tailscale.com/a/abc?next=%2F')).toBe(
      'https://login.tailscale.com/a/abc?next=%2F',
    )
  })

  it.each([
    'http://login.tailscale.com/a/abc',
    'https://login.tailscale.com.evil.example/a/abc',
    'https://login.tailscale.com:8443/a/abc',
    'https://user@login.tailscale.com/a/abc',
    'https://login.tailscale.com/a/abc#fragment',
    'not a url',
  ])('rejects an untrusted authorization URL: %s', (value) => {
    expect(getTrustedTailscaleAuthUrl(value)).toBeUndefined()
  })
})
