import {
  parseInstanceFiles,
  parseLauncherData,
  type InstanceFile,
} from '@xmcl/instance'
import {
  InstanceIOServiceKey,
  type InstanceIOService as IInstanceIOService,
  type InstanceType,
  type ThirdPartyLauncherManifest,
} from '@xmcl/runtime-api'
import { AnyError, isSystemError } from '@xmcl/utils'
import { join } from 'path'
import { Inject, LauncherAppKey, kGameDataPath, type PathResolver } from '~/app'
import { InstanceService } from '~/instance'
import { AbstractService, ExposeServiceKey } from '~/service'
import { VersionService } from '~/launch'
import { LauncherApp } from '../app/LauncherApp'
import { copyPassively, isPathDiskRootPath } from '../util/fs'
import { importLauncherInstance } from './utils/importLauncherInstance'

@ExposeServiceKey(InstanceIOServiceKey)
export class InstanceIOService extends AbstractService implements IInstanceIOService {
  constructor(
    @Inject(LauncherAppKey) app: LauncherApp,
    @Inject(InstanceService) private instanceService: InstanceService,
    @Inject(kGameDataPath) protected getPath: PathResolver,
    @Inject(VersionService) protected versionService: VersionService,
  ) {
    super(app)
  }

  async getGameDefaultPath(type?: 'modrinth' | 'modrinth-instances' | 'vanilla' | 'curseforge') {
    if (type === 'modrinth' || type === 'modrinth-instances') {
      const dir = join(this.app.host.getPath('appData'), 'com.modrinth.theseus')
      if (type === 'modrinth-instances') {
        return join(dir, 'profiles')
      }
      return dir
    }
    if (type === 'curseforge') {
      return join(this.app.host.getPath('home'), 'curseforge', 'minecraft')
    }
    return join(this.app.host.getPath('appData'), '.minecraft')
  }

  async parseInstanceFiles(path: string, type?: InstanceType): Promise<InstanceFile[]> {
    const result = await parseInstanceFiles(path, type === 'prism' ? 'mmc' : type)
    return result
  }

  async parseLauncherData(path: string, type?: InstanceType): Promise<ThirdPartyLauncherManifest> {
    // Refuse drive-root paths up front. The recursive scanners below would
    // otherwise descend into kernel-locked Windows entries (pagefile.sys,
    // System Volume Information, …) and surface noisy EBUSY exceptions
    // during the first-launch migrate wizard.
    if (isPathDiskRootPath(path)) {
      throw new AnyError('BadInstance', `Refusing to scan drive root: ${path}`, undefined, { path })
    }
    try {
      const result = await parseLauncherData(path, type === 'prism' ? 'mmc' : type)
      return result
    } catch (e) {
      if (isSystemError(e)) {
        if (e.code === 'ENOENT') {
          throw new AnyError('BadInstance', undefined, { cause: e }, { path })
        }
      }
      throw e
    }
  }

  async importLauncherData(data: ThirdPartyLauncherManifest): Promise<void> {
    const { instances, folder } = data

    if (folder.assets) {
      await copyPassively(folder.assets, this.getPath('assets'))
    }
    if (folder.libraries) {
      await copyPassively(folder.libraries, this.getPath('libraries'))
    }
    if (folder.versions) {
      await copyPassively(folder.versions, this.getPath('versions'))
    }
    if (folder.jre) {
      await copyPassively(folder.jre, this.getPath('jre'))
    }

    for (const instance of instances) {
      await importLauncherInstance(
        instance,
        this.getPath(),
        (options) => this.instanceService.createInstance(options),
        (id) => this.versionService.refreshVersion(id),
      )
    }
  }
}
