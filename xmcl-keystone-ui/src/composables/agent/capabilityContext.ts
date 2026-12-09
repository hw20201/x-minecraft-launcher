import { type ModFile } from '@/util/mod'
import { injection } from '@/util/inject'
import type { Instance } from '@xmcl/instance'
import {
  InstanceInstallServiceKey,
  InstanceSavesServiceKey,
  InstanceServiceKey,
  ModpackServiceKey,
  VersionInstallServiceKey,
  VersionServiceKey,
  type JavaRecord,
  type UserProfile,
} from '@xmcl/runtime-api'
import type { Ref } from 'vue'
import { kInstance } from '../instance'
import { kInstanceJava, type InstanceJavaStatus } from '../instanceJava'
import { kInstanceJavaDiagnose, type InstanceJavaIssue } from '../instanceJavaDiagnose'
import { kInstanceLaunch } from '../instanceLaunch'
import { kInstanceModsContext } from '../instanceMods'
import { kInstanceResourcePacks, type InstanceResourcePack } from '../instanceResourcePack'
import { kInstanceSave, type InstanceSaveFile } from '../instanceSave'
import { kInstanceShaderPacks, type InstanceShaderFile } from '../instanceShaderPack'
import { kInstanceVersion } from '../instanceVersion'
import { kInstanceVersionInstall, type InstanceInstallInstruction } from '../instanceVersionInstall'
import { kInstances } from '../instances'
import { kJavaContext } from '../java'
import { kModDependenciesCheck } from '../modDependenciesCheck'
import { kModLibCleaner } from '../modLibCleaner'
import { kModUpgrade } from '../modUpgrade'
import { useService } from '../service'
import { kUserContext } from '../user'
import { createAgentModDiagnosis } from './modDiagnosis'

export interface AgentCapabilityContext {
  instance: Ref<Instance>
  javaStatus: Ref<InstanceJavaStatus | undefined>
  userProfile: Ref<UserProfile>
  accounts: Ref<UserProfile[]>
  selectAccount(id: string): void
  mods: Ref<ModFile[]>
  resourcePacks: Ref<InstanceResourcePack[]>
  shaderPacks: Ref<InstanceShaderFile[]>
  selectedShaderPack: Ref<string>
  saves: Ref<InstanceSaveFile[]>
  installInstruction: Ref<InstanceInstallInstruction | undefined>
  installInstance(): Promise<unknown>
  fixInstanceInstall(): Promise<void>
  enableResourcePack(packs: InstanceResourcePack[] | string[]): Promise<unknown>
  disableResourcePack(packs: InstanceResourcePack[]): Promise<unknown>
  selectShaderPack(fileName: string | undefined): void
  launch(): Promise<{ operationId: string; pid?: number; launchId?: string } | undefined>
  killGame(side?: 'client', force?: boolean): Promise<void>
  checkModDependencies(): Promise<unknown>
  diagnoseModCompatibility(changes: { added: string[]; removed: string[] }): Promise<unknown>
  installModDependencies(): Promise<unknown>
  scanUnusedMods(): Promise<unknown>
  checkModUpdates(options: { policy?: string; skipVersion?: boolean }): Promise<unknown>
  stageModUpdates(): Promise<unknown>
  javaList: Ref<JavaRecord[]>
  javaIssue: Ref<InstanceJavaIssue | undefined>
  refreshJavaList(force?: boolean): Promise<void>
  installJava(): Promise<unknown>
}

export function useAgentCapabilityContext() {
  const { instance } = injection(kInstance)
  const { selectedInstance } = injection(kInstances)
  const { resolvedVersion, refreshResolvedVersion } = injection(kInstanceVersion)
  const {
    instruction: installInstruction,
    fix: fixInstanceInstall,
    getInstallInstruction,
    handleInstallInstruction,
    getInstanceLock,
  } = injection(kInstanceVersionInstall)
  const { status: javaStatus } = injection(kInstanceJava)
  const instanceModsContext = injection(kInstanceModsContext)
  const { mods } = instanceModsContext
  const {
    enabled: resourcePacksEnabled,
    disabled: resourcePacksDisabled,
    enable: enableResourcePack,
    disable: disableResourcePack,
  } = injection(kInstanceResourcePacks)
  const { shaderPacks, shaderPack: selectedShaderPack } = injection(kInstanceShaderPacks)
  const { saves } = injection(kInstanceSave)
  const { userProfile, users, select: selectAccount } = injection(kUserContext)
  const { launch, kill } = injection(kInstanceLaunch)
  const dependencyCheck = injection(kModDependenciesCheck)
  const libraryCleaner = injection(kModLibCleaner)
  const modUpgrade = injection(kModUpgrade)
  const { all: javaList, refresh: refreshJavaList } = injection(kJavaContext)
  const { issue: javaIssue } = injection(kInstanceJavaDiagnose)
  const instanceInstall = useService(InstanceInstallServiceKey)
  const instanceService = useService(InstanceServiceKey)
  const modpackService = useService(ModpackServiceKey)
  const savesService = useService(InstanceSavesServiceKey)
  const versionInstallService = useService(VersionInstallServiceKey)
  const versionService = useService(VersionServiceKey)

  const resourcePacks = computed(() => [
    ...resourcePacksEnabled.value,
    ...resourcePacksDisabled.value,
  ])
  const selectedShaderPackName = computed({
    get: () => selectedShaderPack.value ?? '',
    set: (value) => {
      selectedShaderPack.value = value || undefined
    },
  })

  const currentInstancePath = () => selectedInstance.value || instance.value.path || undefined
  const operationId = () => crypto.getRandomValues(new Uint8Array(8)).join('')

  async function installInstance() {
    const path = currentInstancePath()
    if (!path) return { error: 'no instance selected' }
    await refreshResolvedVersion()
    const resolved = resolvedVersion.value
    if (!resolved) return { error: 'instance version is not available' }
    const instruction = await getInstallInstruction(
      path,
      resolved.requirements,
      resolved.version,
      'id' in resolved ? resolved : undefined,
      javaList.value,
    )
    await getInstanceLock(path).runExclusive(() => handleInstallInstruction(instruction))
    await refreshResolvedVersion()
    return { ok: true, instruction }
  }

  async function checkModDependencies() {
    await dependencyCheck.refresh()
    const missing = dependencyCheck.installation.value.map(([file, mod]) => ({
      file: file.path,
      requiredBy: mod.name || mod.fileName,
    }))
    const error = dependencyCheck.error.value
    return {
      missing,
      ...(error ? { error: error instanceof Error ? error.message : String(error) } : {}),
    }
  }

  async function diagnoseModCompatibility(changes: { added: string[]; removed: string[] }) {
    const fileName = (path: string) => path.replace(/\\/g, '/').split('/').at(-1) || path
    const added = new Set(changes.added.map(fileName))
    const removed = new Set(changes.removed.map(fileName).filter((name) => !added.has(name)))

    const settled = await instanceModsContext.revalidateAndWait((mods) => {
      const current = new Set(mods.map((mod) => mod.fileName))
      return (
        [...added].every((name) => current.has(name)) &&
        [...removed].every((name) => !current.has(name))
      )
    })

    return createAgentModDiagnosis(
      instanceModsContext.mods.value,
      instanceModsContext.compatibility.value,
      instanceModsContext.conflicted.value,
      !settled,
      instanceModsContext.loaderIncompatibilities.value,
    )
  }

  async function installModDependencies() {
    const path = currentInstancePath()
    if (!path) return { error: 'no instance selected' }
    const files = dependencyCheck.installation.value.map(([file]) => file)
    if (!files.length)
      return { installed: 0, note: 'No missing dependencies. Run `mod dependencies check` first.' }
    const manifest = await instanceInstall.stageInstanceFiles({
      path,
      oldFiles: [],
      files,
      id: operationId(),
    })
    return { staged: files.length, files: files.map((file) => file.path), manifest }
  }

  async function scanUnusedMods() {
    await libraryCleaner.refresh()
    const unused = libraryCleaner.unusedMods.value.map((file) => ({ path: file.path }))
    const error = libraryCleaner.error.value
    return {
      unused,
      ...(error ? { error: error instanceof Error ? error.message : String(error) } : {}),
    }
  }

  function normalizeUpgradePolicy(
    policy?: string,
  ): 'curseforge' | 'modrinth' | 'curseforgeOnly' | 'modrinthOnly' {
    const candidate = policy ?? String(modUpgrade.upgradePolicy.value)
    if (
      candidate === 'curseforge' ||
      candidate === 'curseforgeOnly' ||
      candidate === 'modrinthOnly'
    )
      return candidate
    return 'modrinth'
  }

  async function checkModUpdates(options: { policy?: string; skipVersion?: boolean }) {
    const policy = normalizeUpgradePolicy(options.policy)
    const skipVersion = options.skipVersion ?? modUpgrade.skipVersion.value
    await modUpgrade.refresh({ policy, skipVersion })
    const updates = Object.values(modUpgrade.plans.value).map((plan) => ({
      mod: plan.mod.name || plan.mod.fileName,
      from: plan.mod.version,
      to:
        'version' in plan
          ? plan.version.version_number || plan.version.name
          : plan.file.displayName || plan.file.fileName,
      source: 'version' in plan ? 'modrinth' : 'curseforge',
    }))
    const error = modUpgrade.error.value
    return {
      updates,
      ...(error ? { error: error instanceof Error ? error.message : String(error) } : {}),
    }
  }

  async function stageModUpdates() {
    const path = currentInstancePath()
    if (!path) return { error: 'no instance selected' }
    const plans = Object.values(modUpgrade.plans.value)
    if (!plans.length)
      return { upgraded: 0, note: 'No updates available. Run `mod update check` first.' }
    const { oldFiles, files } = modUpgrade.prepareUpgradeManifest()
    const manifest = await instanceInstall.stageInstanceFiles({
      path,
      oldFiles,
      files,
      id: operationId(),
    })
    return {
      staged: plans.length,
      mods: plans.map((plan) => plan.mod.name || plan.mod.fileName),
      manifest,
    }
  }

  async function installJava() {
    const required = javaStatus.value?.javaVersion
    if (!required) return { error: 'selected instance has no resolved Java requirement' }
    const installed = await versionInstallService.install({
      type: 'java',
      target: required,
    })
    await refreshJavaList(true).catch(() => undefined)
    return {
      ok: true,
      sourcePreference: 'globalPreferredJavaVendor',
      requiredMajorVersion: required?.majorVersion,
      path: installed.path,
      version: installed.version,
      majorVersion: installed.majorVersion,
    }
  }

  const context: AgentCapabilityContext = {
    instance,
    javaStatus,
    userProfile,
    accounts: users,
    selectAccount,
    mods,
    resourcePacks,
    shaderPacks,
    selectedShaderPack: selectedShaderPackName,
    saves,
    installInstruction,
    installInstance,
    fixInstanceInstall: async () => {
      await fixInstanceInstall()
    },
    enableResourcePack: (packs) => enableResourcePack(packs as any),
    disableResourcePack,
    selectShaderPack: (fileName) => {
      selectedShaderPack.value = fileName
    },
    launch: () => launch(),
    killGame: (side, force) => kill(side, force),
    checkModDependencies,
    diagnoseModCompatibility,
    installModDependencies,
    scanUnusedMods,
    checkModUpdates,
    stageModUpdates,
    javaList,
    javaIssue,
    refreshJavaList,
    installJava,
  }

  return {
    context,
    services: {
      instanceService,
      modpackService,
      savesService,
      versionService,
    },
  }
}
