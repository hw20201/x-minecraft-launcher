import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ResourceDomain } from '../ResourceDomain'
import { getFiles } from './getFile'

describe('getFiles', () => {
  const temporaryDirectories: string[] = []

  afterEach(async () => {
    await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
  })

  it('finds blueprint files in nested folders while exposing their basenames', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'xmcl-resource-'))
    temporaryDirectories.push(directory)
    await mkdir(join(directory, 'folder'))
    await writeFile(join(directory, 'a.nbt'), '')
    await writeFile(join(directory, 'folder', 'b.nbt'), '')
    await writeFile(join(directory, 'folder', 'c.nbt'), '')
    await writeFile(join(directory, 'folder', 'preview.png'), '')
    await writeFile(join(directory, 'folder', 'README'), '')

    const files = await getFiles(directory, ResourceDomain.Blueprints)

    expect(files.map((file) => file.fileName).sort()).toEqual(['a.nbt', 'b.nbt', 'c.nbt'])
    expect(files.map((file) => relative(directory, file.path).replace(/\\/g, '/')).sort()).toEqual([
      'a.nbt',
      'folder/b.nbt',
      'folder/c.nbt',
    ])
  })

  it('cuts blueprint cycles while retaining directory aliases and resource pack entries', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'xmcl-resource-'))
    try {
      const folder = join(directory, 'folder')
      await mkdir(folder)
      await writeFile(join(folder, 'a.nbt'), '')
      const type = process.platform === 'win32' ? 'junction' : 'dir'
      await symlink(folder, join(folder, 'loop'), type)
      await symlink(folder, join(directory, 'alias'), type)
      const blueprints = await getFiles(directory, ResourceDomain.Blueprints)
      expect(blueprints.map((file) => relative(directory, file.path).replace(/\\/g, '/')).sort()).toEqual(['alias/a.nbt', 'folder/a.nbt'])
      const resourcePacks = await getFiles(directory, ResourceDomain.ResourcePacks)
      expect(resourcePacks.map((file) => [file.fileName, file.isDirectory]).sort()).toEqual([['alias', true], ['folder', true]])
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
