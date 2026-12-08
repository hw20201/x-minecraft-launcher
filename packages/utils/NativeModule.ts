import { writeFileSync } from 'fs-extra'
import { unlink } from 'fs/promises'
import { join } from 'path'
import { extract } from 'tar-stream'
import { gunzipSync } from 'zlib'
import { AnyError } from './AnyError'

/**
 * Lazily resolves a native (`*.node`) module from a directory, downloading
 * a tarball release if the binary is missing. Used for `node-datachannel`
 * inside the multiplayer preload, where the runtime can't rely on the
 * normal `npm install` postinstall hook (e.g. portable launcher builds).
 */
export class NativeModuleLoader<T> {
  #retryCount = 0
  #signal = Promise.withResolvers<T>()
  #initPromise: Promise<void> | undefined

  constructor(
    readonly nodeFileName: string,
    readonly getUrl: () => [string, string],
    readonly loader: (root: string, mod: any) => Promise<T>,
  ) {
    this.#signal.promise.catch(() => {})
  }

  #tryResolve = async (root: string): Promise<void> => {
    try {
      const nativeModule = await getDependencyIfExists(root, this.nodeFileName)
      const result = await this.loader(root, nativeModule)
      this.#signal.resolve(result)
    } catch (e) {
      if (this.#retryCount > 3) {
        throw new AnyError('NativeInitError', 'Failed to load ' + this.nodeFileName, { cause: e })
      }
      await downloadNative(root, ...this.getUrl(), this.nodeFileName)
      this.#retryCount++
      return this.#tryResolve(root)
    }
  }

  init(root: string): Promise<void> {
    if (!this.#initPromise) {
      this.#initPromise = this.#tryResolve(root).catch((error) => {
        this.#signal.reject(error)
        throw error
      })
      // The NodeDataChannel caller observes failures through getInstance().
      this.#initPromise.catch(() => {})
    }
    return this.#initPromise
  }

  get retryCount() {
    return this.#retryCount
  }

  getInstance = () => {
    return this.#signal.promise
  }
}

async function getDependencyIfExists(dir: string, fileName: string) {
  const dest = join(dir, fileName)
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require(dest)
    return mod
  } catch {
    await unlink(dest).catch(() => { })
    return undefined
  }
}

async function extractNative(raw: Buffer, fileName: string): Promise<Buffer> {
  const stream = extract()
  const chunks: Buffer[] = []
  let found = false
  const result = Promise.withResolvers<Buffer>()
  stream.on('error', result.reject)
  stream.on('finish', () => found ? result.resolve(Buffer.concat(chunks)) : result.reject(new AnyError('NativeDownloadError', 'Failed to extract ' + fileName)))
  stream.on('entry', (header, entry, next) => {
    if (!found && header.name.endsWith(fileName)) {
      found = true
      entry.on('data', chunk => chunks.push(chunk))
    } else entry.resume()
    entry.on('error', result.reject)
    entry.on('end', next)
  })
  stream.end(raw)
  return result.promise
}

async function downloadNative(dir: string, primary: string, fallback: string, fileName: string) {
  // Download the tarball and extract it to the specified directory
  const dest = join(dir, fileName)

  const download = (u: string) => fetch(u).then((res) => {
    if (!res.ok || !res.body) {
      throw new AnyError('NativeDownloadError', 'Failed to download ' + fileName)
    }
    return res.arrayBuffer()
  })

  const buf = await download(primary).catch(() => {
    return download(fallback)
  })

  writeFileSync(dest, await extractNative(gunzipSync(buf), fileName))

  return dest
}
