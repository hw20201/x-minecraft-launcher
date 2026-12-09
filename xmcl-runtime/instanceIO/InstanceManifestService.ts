import { CurseforgeV1Client } from '@xmcl/curseforge'
import { generateInstanceManifest, getInstanceFiles, getInstanceManifestFingerprintSource, type InstanceFile } from '@xmcl/instance'
import { ModrinthV2Client } from '@xmcl/modrinth'
import { InstanceIOException, InstanceManifestServiceKey, type GetManifestOptions, type InstanceManifestService as IInstanceManifestService, type InstanceManifest } from '@xmcl/runtime-api'
import { join } from 'path'
import { createHash } from 'crypto'
import { Inject, LauncherAppKey } from '~/app'
import { InstanceService } from '~/instance'
import { kResourceManager, kResourceWorker } from '~/resource'
import { AbstractService, ExposeServiceKey, Singleton } from '~/service'
import { LauncherApp } from '../app/LauncherApp'
import { resolveInstanceFiles } from './utils/resolveInstanceFiles'

@ExposeServiceKey(InstanceManifestServiceKey)
export class InstanceManifestService extends AbstractService implements IInstanceManifestService {
  constructor(@Inject(LauncherAppKey) app: LauncherApp,
  ) {
    super(app)
  }

  @Singleton(p => JSON.stringify(p))
  async getInstanceManifest(options: GetManifestOptions): Promise<InstanceManifest> {
    const instancePath = options?.path

    const instanceService = await this.app.registry.get(InstanceService)

    const instance = instanceService.state.all[instancePath]

    if (!instance) {
      throw new InstanceIOException({ instancePath, type: 'instanceNotFound' })
    }

    const worker = await this.app.registry.get(kResourceWorker)
    const manager = await this.app.registry.get(kResourceManager)

    const undecorated = new Set<InstanceFile>()
    const result = await generateInstanceManifest(options, instance, worker, manager, this, undecorated)

    await resolveInstanceFiles(
      undecorated,
      await this.app.registry.get(CurseforgeV1Client),
      await this.app.registry.get(ModrinthV2Client),
    )

    result.fingerprint = createHash('sha256')
      .update(getInstanceManifestFingerprintSource(result))
      .digest('hex')

    return result
  }
}
