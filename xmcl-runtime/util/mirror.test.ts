import { describe, expect, it } from 'vitest'
import { getApiSets, shouldOverrideApiSet } from '../settings/settings'
import { getApiSetUrls, mapUrlToApiSet, resolveApiSetUrls } from './mirror'

const bmcl = { name: 'bmcl', url: 'https://bmclapi2.bangbang93.com' }
const campus = { name: 'campus', url: 'https://mirrors.example.edu/bmclapi' }
const settings = (preference: string, apiSets = [bmcl, campus]) =>
  ({ apiSetsPreference: preference, apiSets }) as any

describe('api set url mapping', () => {
  it('maps official hosts onto a mirror root', () => {
    expect(
      mapUrlToApiSet('https://launchermeta.mojang.com/mc/game/version_manifest.json', bmcl),
    ).toBe('https://bmclapi2.bangbang93.com/mc/game/version_manifest.json')
    expect(mapUrlToApiSet('https://libraries.minecraft.net/com/example/lib.jar', campus))
      .toBe('https://mirrors.example.edu/bmclapi/libraries/com/example/lib.jar')
    expect(mapUrlToApiSet('https://meta.fabricmc.net/v2/versions/loader', bmcl))
      .toBe('https://bmclapi2.bangbang93.com/fabric-meta/v2/versions/loader')
  })

  it('returns nothing for hosts no mirror serves', () => {
    expect(mapUrlToApiSet('https://example.com/x', bmcl)).toBeUndefined()
    expect(getApiSetUrls('https://example.com/x', [bmcl])).toEqual([])
  })

  it('keeps the official url as the last fallback and de-duplicates', () => {
    const official = 'https://piston-meta.mojang.com/v1/packages/abc/1.21.json'
    expect(resolveApiSetUrls(official, [bmcl, bmcl])).toEqual([
      'https://bmclapi2.bangbang93.com/v1/packages/abc/1.21.json',
      official,
    ])
  })
})

describe('api set preference', () => {
  it('orders the preferred set first', () => {
    expect(getApiSets(settings('campus')).map((s) => s.name)).toEqual(['campus', 'bmcl'])
    expect(getApiSets(settings('')).map((s) => s.name)).toEqual(['bmcl', 'campus'])
  })

  it('decides mirror usage from the preference and the GFW probe', () => {
    expect(shouldOverrideApiSet(settings('mojang'), true)).toBe(false)
    expect(shouldOverrideApiSet(settings(''), false)).toBe(false)
    expect(shouldOverrideApiSet(settings(''), true)).toBe(true)
    expect(shouldOverrideApiSet(settings('bmcl'), false)).toBe(true)
    expect(shouldOverrideApiSet(settings('campus'), false)).toBe(true)
    // Unknown set name falls back to the auto behavior.
    expect(shouldOverrideApiSet(settings('missing'), false)).toBe(false)
    expect(shouldOverrideApiSet(settings('missing'), true)).toBe(true)
  })
})
