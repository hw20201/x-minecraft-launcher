import { createServer } from 'http'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { downloadFiles, resolveMirrorUrl, resolveMirrorUrls } from './download'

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

describe('download files', () => {
  it('treats a negative expected size as unknown', async () => {
    const content = Buffer.from('hello mirror')
    const server = createServer((_req, res) => {
      res.writeHead(200, { 'Content-Length': String(content.length) })
      res.end(content)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
    const dir = await mkdtemp(join(tmpdir(), 'xmcl-server-download-'))
    try {
      const path = join(dir, 'library.jar')
      // -1 is the installer's "unknown size" sentinel: it must not be compared
      // against the downloaded bytes.
      await downloadFiles([{ path, urls: [`http://127.0.0.1:${address.port}/library.jar`], size: -1 }])
      expect((await readFile(path)).equals(content)).toBe(true)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('re-downloads a 0-byte cache file when size and checksum are unknown', async () => {
    const content = Buffer.from('fresh content')
    let requests = 0
    const server = createServer((_req, res) => {
      requests += 1
      res.writeHead(200, { 'Content-Length': String(content.length) })
      res.end(content)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
    const dir = await mkdtemp(join(tmpdir(), 'xmcl-server-download-'))
    try {
      const path = join(dir, 'library.jar')
      const url = `http://127.0.0.1:${address.port}/library.jar`
      // A stale empty file is not a cache hit: download it again.
      await writeFile(path, '')
      await downloadFiles([{ path, urls: [url], size: -1 }])
      expect(requests).toBe(1)
      expect((await readFile(path)).equals(content)).toBe(true)

      // The same unknown metadata on a non-empty file is trusted: no request.
      await downloadFiles([{ path, urls: [url] }])
      expect(requests).toBe(1)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
      await rm(dir, { recursive: true, force: true })
    }
  })
})
