import { describe, expect, it } from 'vitest'
import { resolveMirrorUrl, resolveMirrorUrls } from './download'

const BMCL = 'https://bmclapi2.bangbang93.com'

describe('mirror url resolution', () => {
  it('maps Mojang hosts onto the mirror root', () => {
    expect(resolveMirrorUrl('https://launchermeta.mojang.com/mc/game/version_manifest.json', BMCL))
      .toBe(`${BMCL}/mc/game/version_manifest.json`)
    expect(resolveMirrorUrl('https://piston-data.mojang.com/v1/objects/abc/client.jar', BMCL))
      .toBe(`${BMCL}/v1/objects/abc/client.jar`)
  })

  it('maps maven and meta hosts onto their mirror paths', () => {
    expect(resolveMirrorUrl('https://libraries.minecraft.net/com/example/lib.jar', BMCL))
      .toBe(`${BMCL}/libraries/com/example/lib.jar`)
    expect(resolveMirrorUrl('https://meta.fabricmc.net/v2/versions/loader', BMCL))
      .toBe(`${BMCL}/fabric-meta/v2/versions/loader`)
    expect(resolveMirrorUrl('https://maven.fabricmc.net/net/fabricmc/x.jar', BMCL))
      .toBe(`${BMCL}/maven/net/fabricmc/x.jar`)
  })

  it('keeps unknown urls untouched and appends the official fallback', () => {
    const official = 'https://launchermeta.mojang.com/mc/game/version_manifest.json'
    expect(resolveMirrorUrl('https://example.com/file', BMCL)).toBe('https://example.com/file')
    expect(resolveMirrorUrls([official], BMCL)).toEqual([
      `${BMCL}/mc/game/version_manifest.json`,
      official,
    ])
    expect(resolveMirrorUrls([official], undefined)).toEqual([official])
  })
})
