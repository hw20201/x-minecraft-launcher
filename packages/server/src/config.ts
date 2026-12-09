import { copyFile, mkdir, readdir, readFile, readlink, rename, rm, symlink, writeFile } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'

// ---------------------------------------------------------------------------
// server.properties
// ---------------------------------------------------------------------------

export async function listProperties(path: string): Promise<Array<[string, string]>> {
  const content = await readFile(path, 'utf8').catch(() => '')
  const entries: Array<[string, string]> = []
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const index = trimmed.indexOf('=')
    if (index <= 0) continue
    entries.push([trimmed.slice(0, index), trimmed.slice(index + 1)])
  }
  return entries
}

export async function readProperties(path: string): Promise<Record<string, string>> {
  return Object.fromEntries(await listProperties(path))
}

async function editPropertiesFile(
  path: string,
  edit: (lines: string[], key: string) => { lines: string[]; changed: boolean },
  key: string,
): Promise<boolean> {
  const content = await readFile(path, 'utf8').catch(() => '')
  const lines = content.split('\n')
  const result = edit(lines, key)
  if (result.changed) {
    await mkdir(join(path, '..'), { recursive: true })
    await writeFile(path, result.lines.join('\n'))
  }
  return result.changed
}

export async function setProperty(path: string, key: string, value: string): Promise<boolean> {
  if (!key || key.includes('=') || key.includes('\n')) {
    throw new Error(`Invalid property key: ${key}`)
  }
  if (value.includes('\n')) {
    throw new Error('Property values cannot contain newlines')
  }
  return editPropertiesFile(
    path,
    (lines, name) => {
      const index = lines.findIndex((line) => line.startsWith(`${name}=`))
      if (index >= 0) {
        const changed = lines[index] !== `${name}=${value}`
        lines[index] = `${name}=${value}`
        return { lines, changed }
      }
      let insertAt = lines.length
      while (insertAt > 0 && lines[insertAt - 1].trim() === '') insertAt -= 1
      lines.splice(insertAt, 0, `${name}=${value}`)
      return { lines, changed: true }
    },
    key,
  )
}

export async function unsetProperty(path: string, key: string): Promise<boolean> {
  return editPropertiesFile(
    path,
    (lines, name) => {
      const next = lines.filter((line) => !line.startsWith(`${name}=`))
      return { lines: next, changed: next.length !== lines.length }
    },
    key,
  )
}

// ---------------------------------------------------------------------------
// eula.txt
// ---------------------------------------------------------------------------

export async function readEula(serverDir: string): Promise<boolean | undefined> {
  const content = await readFile(join(serverDir, 'eula.txt'), 'utf8').catch(() => undefined)
  if (content === undefined) return undefined
  return /^eula=true\s*$/m.test(content)
}

export async function writeEula(serverDir: string, accepted: boolean): Promise<void> {
  await mkdir(serverDir, { recursive: true })
  await writeFile(join(serverDir, 'eula.txt'), `eula=${accepted}\n`)
}

// ---------------------------------------------------------------------------
// world linking
// ---------------------------------------------------------------------------

async function readlinkSafe(path: string): Promise<string> {
  try {
    return await readlink(path)
  } catch {
    return ''
  }
}

async function linkDirectory(source: string, target: string): Promise<void> {
  try {
    await symlink(source, target, 'dir')
  } catch (error) {
    if (process.platform === 'win32') {
      await symlink(source, target, 'junction')
    } else {
      throw error
    }
  }
}

export async function getLinkedServerWorld(serverDir: string): Promise<string | undefined> {
  const worldPath = join(serverDir, 'world')
  if (!existsSync(worldPath)) return undefined
  return (await readlinkSafe(worldPath)) || worldPath
}

export async function linkSaveAsServerWorld(
  serverDir: string,
  savesDir: string,
  saveName: string,
): Promise<string> {
  const savePath = saveName.includes('/') || saveName.includes('\\')
    ? saveName
    : join(savesDir, saveName)
  if (!existsSync(savePath)) {
    throw new Error(`Save not found: ${savePath}`)
  }
  const worldPath = join(serverDir, 'world')
  if (existsSync(worldPath)) {
    const linked = await readlinkSafe(worldPath)
    if (linked === savePath) return savePath
    if (!linked) {
      // A real world folder: keep it as a backup instead of destroying it.
      let backup = join(serverDir, 'world-backup')
      while (existsSync(backup)) {
        backup = `${backup}-backup`
      }
      await rename(worldPath, backup)
    } else {
      await rm(worldPath, { recursive: true, force: true })
    }
  }
  await mkdir(serverDir, { recursive: true })
  await linkDirectory(savePath, worldPath)
  return savePath
}

export async function unlinkServerWorld(serverDir: string): Promise<boolean> {
  const worldPath = join(serverDir, 'world')
  if (!existsSync(worldPath)) return false
  const linked = await readlinkSafe(worldPath)
  if (!linked) {
    throw new Error(`${worldPath} is a real world folder, not a link; refusing to remove it`)
  }
  await rm(worldPath, { recursive: true, force: true })
  return true
}

// ---------------------------------------------------------------------------
// mods
// ---------------------------------------------------------------------------

export interface DeployModsOptions {
  fromInstance: string
  clean?: boolean
  includeDisabled?: boolean
}

export async function deployMods(
  serverDir: string,
  options: DeployModsOptions,
): Promise<{ copied: string[]; skipped: number }> {
  const sourceDir = join(options.fromInstance, 'mods')
  const entries = await readdir(sourceDir).catch(() => {
    throw new Error(`No mods folder at ${sourceDir}`)
  })
  const targetDir = join(serverDir, 'mods')
  if (options.clean) {
    await rm(targetDir, { recursive: true, force: true })
  }
  await mkdir(targetDir, { recursive: true })
  const copied: string[] = []
  let skipped = 0
  for (const entry of entries) {
    if (entry.endsWith('.disabled')) {
      if (!options.includeDisabled) {
        skipped += 1
        continue
      }
      await copyFile(join(sourceDir, entry), join(targetDir, entry.replace(/\.disabled$/, '')))
      copied.push(entry.replace(/\.disabled$/, ''))
      continue
    }
    await copyFile(join(sourceDir, entry), join(targetDir, entry))
    copied.push(entry)
  }
  return { copied, skipped }
}

export async function listServerMods(serverDir: string): Promise<string[]> {
  return (await readdir(join(serverDir, 'mods')).catch(() => [])).sort()
}
