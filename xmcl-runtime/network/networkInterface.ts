import { DownloadBaseOptions } from '@xmcl/file-transfer'
import { NetworkStatus } from '@xmcl/runtime-api'
import type { Dispatcher } from 'undici'
import { InjectionKey } from '~/app'
import { BmclDownloadController } from './BmclDownloadController'

export const kNetworkInterface: InjectionKey<NetworkInterface> = Symbol('NetworkInterface')
export const kDownloadOptions : InjectionKey<DownloadBaseOptions> = Symbol('DownloadOptions')
export const kDownloadController: InjectionKey<BmclDownloadController> = Symbol('DownloadController')

export interface NetworkInterface {
  getNetworkStatus(): NetworkStatus
  destroyPool(origin: string): Promise<void>
  onNetworkActivityChange(callback: (active: boolean) => void): void
  /**
   * Dispatcher shared with the launcher's downloads. It carries the user's
   * HTTP proxy configuration, so ad-hoc requests (such as the download source
   * latency probe) must use it instead of the global fetch to respect the proxy.
   */
  dispatcher: Dispatcher
}
