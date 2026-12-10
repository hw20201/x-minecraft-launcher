import { createHash } from 'crypto'
import { createReadStream, createWriteStream, statSync } from 'fs'
import { mkdir, rename, rm, stat } from 'fs/promises'
import { dirname } from 'path'
import { Readable } from 'stream'
import { pipeline } from 'stream/promises'
import type { InstallFile } from '@xmcl/installer/installManifest'

/**
 * Prefix table mapping official hosts onto a BMCLAPI-compatible mirror root.
 * Mirrors HMCL's download provider table so a custom mirror (BMCLAPI, MCBBS
 * successors, campus mirrors) can serve metadata, jars, libraries and assets.
 */
const MIRROR_PREFIXES: Array<[string, string]> = [
  ['https://launchermeta.mojang.com', ''],
  ['https://piston-meta.mojang.com', ''],
  ['https://piston-data.mojang.com', ''],
  ['https://launcher.mojang.com', ''],
  ['https://libraries.minecraft.net', '/libraries'],
  ['https://maven.minecraftforge.net', '/maven'],
  ['https://files.minecraftforge.net/maven', '/maven'],
  ['https://maven.neoforged.net/releases', '/maven'],
  ['https://meta.fabricmc.net', '/fabric-meta'],
  ['https://maven.fabricmc.net', '/maven'],
  ['https://meta.quiltmc.org', '/quilt-meta'],
  ['https://maven.quiltmc.org/repository/release', '/maven'],
  ['https://authlib-injector.yushi.moe', '/mirrors/authlib-injector'],
  ['https://bmclapi2.bangbang93.com', ''],
]

export function resolveMirrorUrl(url: string, mirror: string | undefined): string {
  if (!mirror) return url
  const base = mirror.replace(/\/+$/, '')
  for (const [prefix, suffix] of MIRROR_PREFIXES) {
    if (url.startsWith(prefix)) {
      return base + suffix + url.slice(prefix.length)
    }
  }
  return url
}

/**
 * Mirror URLs first, official URLs always kept as the final fallback.
 * De-duplicated while preserving order.
 */
export function resolveMirrorUrls(urls: string[], mirror: string | undefined): string[] {
  if (!mirror) return urls
  return [...new Set([...urls.map((url) => resolveMirrorUrl(url, mirror)), ...urls])]
}

export interface DownloadOptions {
  mirror?: string
  concurrency?: number
  signal?: AbortSignal
  log?: (message: string) => void
}

export async function downloadFiles(files: InstallFile[], options: DownloadOptions = {}): Promise<void> {
  const queue = [...files]
  const total = queue.length
  let completed = 0
  const concurrency = Math.min(Math.max(1, options.concurrency ?? 8), Math.max(1, queue.length))
  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length > 0) {
      const file = queue.shift()!
      await downloadFile(file, options)
      completed += 1
      if (options.log && (completed % 100 === 0 || completed === total)) {
        options.log(`downloaded ${completed}/${total} file(s)`)
      }
    }
  })
  await Promise.all(workers)
}

/**
 * A non-negative size is a real expectation; `-1` is the installer's
 * "unknown size" sentinel and must never be compared against the bytes on disk.
 */
function hasKnownSize(file: InstallFile): file is InstallFile & { size: number } {
  return typeof file.size === 'number' && file.size >= 0
}

async function isFileValid(file: InstallFile): Promise<boolean> {
  try {
    const info = await stat(file.path)
    if (!info.isFile()) return false
    if (hasKnownSize(file) && info.size !== file.size) return false
    if (file.checksum) {
      return (await checksum(file.path, file.checksum.algorithm)) === file.checksum.value
    }
    // Neither an expected size nor a checksum: existence alone is not proof.
    // A 0-byte leftover (interrupted write, placeholder) must be re-downloaded.
    return hasKnownSize(file) || info.size > 0
  } catch {
    return false
  }
}

async function downloadFile(file: InstallFile, options: DownloadOptions): Promise<void> {
  if (await isFileValid(file)) return
  const urls = resolveMirrorUrls(file.urls, options.mirror)
  const failures: string[] = []
  for (const url of urls) {
    options.signal?.throwIfAborted()
    const temporary = `${file.path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
    try {
      const response = await fetch(url, { signal: options.signal, redirect: 'follow' })
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)
      await mkdir(dirname(file.path), { recursive: true })
      try {
        await pipeline(Readable.fromWeb(response.body as any), createWriteStream(temporary))
        const info = statSync(temporary)
        if (hasKnownSize(file) && info.size !== file.size) {
          throw new Error(`size mismatch: expected ${file.size}, got ${info.size}`)
        }
        if (file.checksum) {
          const actual = await checksum(temporary, file.checksum.algorithm)
          if (actual !== file.checksum.value) {
            throw new Error(`checksum mismatch: expected ${file.checksum.value}, got ${actual}`)
          }
        }
        await rename(temporary, file.path)
        return
      } catch (error) {
        await rm(temporary, { force: true }).catch(() => undefined)
        throw error
      }
    } catch (error) {
      if (options.signal?.aborted) throw error
      failures.push(`${url} -> ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  throw new Error(`Failed to download ${file.path}\n  ${failures.join('\n  ')}`)
}

export function checksum(path: string, algorithm: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash(algorithm)
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')))
  })
}
