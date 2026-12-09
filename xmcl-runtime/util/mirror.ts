import type { Settings } from '@xmcl/runtime-api'

type ApiSet = Settings['apiSets'][number]

/**
 * Prefix table mapping official hosts onto a BMCLAPI-compatible mirror root.
 * Mirrors HMCL's download provider table so a custom mirror (BMCLAPI, a
 * campus mirror, ...) can serve metadata, jars, libraries and assets.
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

/**
 * Map one official URL onto an api-set root. Returns undefined when the host
 * is not served by mirrors (the caller then keeps the official URL).
 */
export function mapUrlToApiSet(url: string, apiSet: ApiSet): string | undefined {
  const base = apiSet.url.replace(/\/+$/, '')
  if (!base) return undefined
  for (const [prefix, suffix] of MIRROR_PREFIXES) {
    if (url.startsWith(prefix)) {
      return base + suffix + url.slice(prefix.length)
    }
  }
  return undefined
}

/**
 * All mirrored URLs for one official URL, in api-set order, de-duplicated.
 * The official URL is never included.
 */
export function getApiSetUrls(url: string, apiSets: ApiSet[]): string[] {
  return [
    ...new Set(
      apiSets
        .map((apiSet) => mapUrlToApiSet(url, apiSet))
        .filter((value): value is string => !!value && value !== url),
    ),
  ]
}

/**
 * Mirrored URLs first, official URL always kept as the final fallback.
 */
export function resolveApiSetUrls(url: string, apiSets: ApiSet[]): string[] {
  return [...getApiSetUrls(url, apiSets), url]
}
