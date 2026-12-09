import { tmpdir } from 'os'
import { delimiter, join } from 'path'
import { describe, expect, it } from 'vitest'
import { resolveServerJvmArguments } from './launch'

const root = join(tmpdir(), 'xmcl-server-root')

describe('resolveServerJvmArguments', () => {
  it('rebases Forge module paths, libraryDirectory and legacyClassPath onto the instance root', () => {
    const jvm = [
      '-p',
      `libraries/a.jar${delimiter}libraries/b.jar`,
      '--add-modules',
      'ALL-MODULE-PATH',
      '-DlibraryDirectory=libraries',
      `-DlegacyClassPath=libraries/c.jar${delimiter}libraries/d.jar`,
      '-DignoreList=bootstraplauncher,securejarhandler',
    ]
    expect(resolveServerJvmArguments(jvm, root)).toEqual([
      '-p',
      [join(root, 'libraries/a.jar'), join(root, 'libraries/b.jar')].join(delimiter),
      '--add-modules',
      'ALL-MODULE-PATH',
      `-DlibraryDirectory=${join(root, 'libraries')}`,
      `-DlegacyClassPath=${[join(root, 'libraries/c.jar'), join(root, 'libraries/d.jar')].join(delimiter)}`,
      '-DignoreList=bootstraplauncher,securejarhandler',
    ])
  })

  it('keeps absolute paths untouched and rewrites both module-path forms', () => {
    const modulePath = join(root, 'libraries/c.jar')
    const libraryDirectory = join(root, 'custom-libs')
    expect(
      resolveServerJvmArguments(
        ['--module-path', modulePath, `-DlibraryDirectory=${libraryDirectory}`],
        root,
      ),
    ).toEqual(['--module-path', modulePath, `-DlibraryDirectory=${libraryDirectory}`])
    expect(
      resolveServerJvmArguments(['--module-path=libraries/c.jar', '--upgrade-module-path=libraries/d.jar'], root),
    ).toEqual([
      `--module-path=${join(root, 'libraries/c.jar')}`,
      `--upgrade-module-path=${join(root, 'libraries/d.jar')}`,
    ])
  })

  it('leaves unrelated JVM arguments untouched', () => {
    const jvm = [
      '-Xmx2G',
      '--add-opens',
      'java.base/java.util.jar=cpw.mods.securejarhandler',
      '-DmergeModules=jna-5.8.0.jar',
    ]
    expect(resolveServerJvmArguments(jvm, root)).toEqual(jvm)
  })
})
