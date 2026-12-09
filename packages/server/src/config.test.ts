import { mkdir, mkdtemp, readFile, readlink, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  deployMods,
  getLinkedServerWorld,
  linkSaveAsServerWorld,
  listProperties,
  readEula,
  setProperty,
  unlinkServerWorld,
  unsetProperty,
  writeEula,
} from './config'

const dirs: string[] = []

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'xmcl-server-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('server.properties editing', () => {
  it('replaces one key and preserves comments and other keys', async () => {
    const dir = await tempDir()
    const path = join(dir, 'server.properties')
    await writeFile(path, '# a comment\nmotd=Old\nport=25565\n')

    await setProperty(path, 'motd', 'New')
    expect(await readFile(path, 'utf8')).toBe('# a comment\nmotd=New\nport=25565\n')

    await setProperty(path, 'pvp', 'true')
    expect(await readFile(path, 'utf8')).toBe('# a comment\nmotd=New\nport=25565\npvp=true\n')
  })

  it('removes a key without touching the rest', async () => {
    const dir = await tempDir()
    const path = join(dir, 'server.properties')
    await writeFile(path, 'motd=Hello\nport=25565\n')

    await unsetProperty(path, 'motd')
    expect(await listProperties(path)).toEqual([['port', '25565']])
  })

  it('rejects keys and values that would corrupt the file', async () => {
    const dir = await tempDir()
    const path = join(dir, 'server.properties')
    await expect(setProperty(path, 'bad=key', 'x')).rejects.toThrow('Invalid property key')
    await expect(setProperty(path, 'ok', 'line1\nline2')).rejects.toThrow('newlines')
  })
})

describe('eula.txt', () => {
  it('reads and writes the accepted state', async () => {
    const dir = await tempDir()
    expect(await readEula(dir)).toBeUndefined()
    await writeEula(dir, true)
    expect(await readEula(dir)).toBe(true)
    await writeEula(dir, false)
    expect(await readEula(dir)).toBe(false)
  })
})

describe('world linking', () => {
  it('links a save as the server world and can unlink it', async () => {
    const dir = await tempDir()
    const serverDir = join(dir, 'server')
    const save = join(dir, 'saves', 'Survival')
    await mkdir(save, { recursive: true })
    await mkdir(serverDir, { recursive: true })

    await linkSaveAsServerWorld(serverDir, join(dir, 'saves'), 'Survival')
    expect(await readlink(join(serverDir, 'world'))).toBe(save)
    expect(await getLinkedServerWorld(serverDir)).toBe(save)

    expect(await unlinkServerWorld(serverDir)).toBe(true)
    expect(await getLinkedServerWorld(serverDir)).toBeUndefined()
  })

  it('moves a real world folder to a backup before linking', async () => {
    const dir = await tempDir()
    const serverDir = join(dir, 'server')
    const world = join(serverDir, 'world')
    await mkdir(world, { recursive: true })
    await writeFile(join(world, 'level.dat'), 'old')
    await mkdir(join(dir, 'saves', 'Creative'), { recursive: true })

    await linkSaveAsServerWorld(serverDir, join(dir, 'saves'), 'Creative')
    expect(await readFile(join(serverDir, 'world-backup', 'level.dat'), 'utf8')).toBe('old')
  })

  it('refuses to unlink a real world folder', async () => {
    const dir = await tempDir()
    const serverDir = join(dir, 'server')
    await mkdir(join(serverDir, 'world'), { recursive: true })
    await expect(unlinkServerWorld(serverDir)).rejects.toThrow('real world folder')
  })
})

describe('mods deployment', () => {
  it('copies enabled mods and skips disabled ones', async () => {
    const dir = await tempDir()
    const instance = join(dir, 'instance')
    await mkdir(join(instance, 'mods'), { recursive: true })
    await writeFile(join(instance, 'mods', 'a.jar'), 'a')
    await writeFile(join(instance, 'mods', 'b.jar.disabled'), 'b')
    const serverDir = join(dir, 'server')

    const result = await deployMods(serverDir, { fromInstance: instance })
    expect(result.copied).toEqual(['a.jar'])
    expect(result.skipped).toBe(1)
    expect(await readFile(join(serverDir, 'mods', 'a.jar'), 'utf8')).toBe('a')
  })
})
