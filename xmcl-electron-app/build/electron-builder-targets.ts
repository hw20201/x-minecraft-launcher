import { createTargets, Platform } from 'electron-builder'
import type { Configuration } from 'electron-builder'

/** Resolve an explicitly requested private packaging target. */
export function resolveBuildTargets(buildTarget?: string) {
  if (buildTarget === 'win-x64') {
    return createTargets([Platform.WINDOWS], 'nsis', 'x64')
  }
  return undefined
}

/** Keep Linux cross-build artifacts correctly labeled for their Windows target. */
export function resolveBuildConfiguration(config: Configuration, buildTarget?: string): Configuration {
  if (buildTarget !== 'win-x64') return config
  return {
    ...config,
    artifactName: 'xmcl-${version}-win-${arch}.${ext}',
    win: { ...(config.win ?? {}), signAndEditExecutable: false },
  }
}
