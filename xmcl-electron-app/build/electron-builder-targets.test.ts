import { Arch, Platform } from 'electron-builder'
import type { Configuration } from 'electron-builder'
import { describe, expect, it } from 'vitest'
import { resolveBuildConfiguration, resolveBuildTargets } from './electron-builder-targets'

const config: Configuration = {
  productName: 'XMCL',
  artifactName: 'xmcl-${version}-${platform}-${arch}.${ext}',
  win: { target: 'nsis' },
}

describe('electron-builder target selection', () => {
  it('selects only Windows x64 NSIS for the explicit private target', () => {
    const targets = resolveBuildTargets('win-x64')
    expect(targets?.size).toBe(1)
    expect(targets?.get(Platform.WINDOWS)?.get(Arch.x64)).toEqual(['nsis'])
  })

  it('leaves target selection to the configured defaults when no explicit target is set', () => {
    expect(resolveBuildTargets()).toBeUndefined()
  })

  it('labels the private cross-build artifact as Windows and disables Linux-incompatible executable editing', () => {
    expect(resolveBuildConfiguration(config, 'win-x64')).toMatchObject({
      artifactName: 'xmcl-${version}-win-${arch}.${ext}',
      win: { target: 'nsis', signAndEditExecutable: false },
    })
    expect(config.win?.signAndEditExecutable).toBeUndefined()
  })

  it('leaves normal build configuration unchanged', () => {
    expect(resolveBuildConfiguration(config)).toBe(config)
  })
})
