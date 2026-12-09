import { Client } from 'undici'
import { LauncherAppPlugin } from '~/app'
import { GFW, kGFW } from '../gfw'

export const pluginGFW: LauncherAppPlugin = (app) => {
  const logger = app.getLogger('GFW')
  async function probe(url: string): Promise<boolean> {
    const client = new Client(url)
    try {
      await client.request({
        method: 'HEAD',
        path: '/',
        connectTimeout: 4000,
        headersTimeout: 4000,
      })
      return true
    } catch {
      return false
    } finally {
      client.close()
    }
  }
  async function updateGFW() {
    // Decide by reachability instead of a latency race: Google reachable means
    // a global network even when a domestic mirror happens to answer faster.
    // Both probes run in parallel; the blocked one is bounded by the timeout.
    const [google, taobao] = await Promise.all([
      probe('https://www.google.com'),
      probe('https://registry.npmmirror.com'),
    ])
    const networkEnv = google ? 'global' as const : taobao ? 'cn' as const : 'global' as const
    logger.log(
      networkEnv === 'cn'
        ? 'Detected current in Chinese Mainland.'
        : 'Detected current NOT in Chinese Mainland.',
    )
    return networkEnv
  }
  app.registry.register(kGFW, new GFW(updateGFW()))
}
