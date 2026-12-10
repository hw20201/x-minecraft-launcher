<template>
  <div
    data-testid="servers-page"
    class="servers-desktop flex h-full min-h-0 w-full select-none"
  >
    <aside class="servers-rail workspace-side-panel flex flex-col">
      <div class="rail-brand">
        <v-avatar color="primary" variant="tonal" size="38">
          <v-icon>dns</v-icon>
        </v-avatar>
        <div class="min-w-0">
          <div class="text-subtitle-1 font-weight-bold truncate">
            {{ t('server.connectServer') }}
          </div>
          <div class="text-caption text-medium-emphasis truncate">
            {{ t('server.connectServerSubtitle') }}
          </div>
        </div>
      </div>

      <div class="mt-4 px-1">
        <div class="text-overline text-medium-emphasis">
          {{ t('server.instance') }}
        </div>
        <v-select
          data-testid="servers-instance-select"
          :items="instances"
          item-title="name"
          item-value="path"
          :model-value="path"
          density="compact"
          variant="outlined"
          hide-details
          @update:model-value="select"
        />
      </div>

      <div class="mt-4 px-1">
        <div class="text-overline text-medium-emphasis">
          {{ t('server.quickConnect') }}
        </div>
        <v-text-field
          v-model="address"
          data-testid="servers-quick-address"
          :placeholder="t('server.addressHint')"
          density="compact"
          variant="outlined"
          hide-details
          @keydown.enter="connect"
        />
        <v-btn
          data-testid="servers-quick-connect"
          class="mt-2"
          block
          color="primary"
          variant="flat"
          prepend-icon="sports_esports"
          :loading="launching"
          :disabled="!address.trim()"
          @click="connect"
        >
          {{ t('server.connect') }}
        </v-btn>
      </div>
    </aside>

    <main class="custom-scrollbar min-w-0 flex-grow overflow-y-auto p-4">
      <div class="flex flex-col gap-4">
        <HomeServerCard />
        <BaseSettingServer />
      </div>
    </main>
  </div>
</template>

<script lang="ts" setup>
import { kInstance } from '@/composables/instance'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { useNotifier } from '@/composables/notifier'
import { getErrorMessage } from '@/util/error'
import { injection } from '@/util/inject'
import { parseServerAddress } from '@xmcl/runtime-api'
import BaseSettingServer from './BaseSettingServer.vue'
import HomeServerCard from './HomeServerCard.vue'

const { t } = useI18n()
const { notify } = useNotifier()
const { instances, path, select } = injection(kInstance)
const { launch, launching } = injection(kInstanceLaunch)

const address = ref('')

// parseServerAddress only fails on empty input (it falls back to `{ host: trimmed }`),
// so validate its output to tell a malformed address apart from an empty one.
function isValidServerAddress(parsed: { host: string; port?: number }) {
  if (!parsed.host || /\s/.test(parsed.host)) return false
  if (parsed.port !== undefined && (!Number.isInteger(parsed.port) || parsed.port < 1 || parsed.port > 65535)) return false
  return true
}

async function connect() {
  if (launching.value) return
  const raw = address.value.trim()
  if (!raw) {
    notify({ level: 'error', title: t('server.hostRequired') })
    return
  }
  const parsed = parseServerAddress(raw)
  if (!parsed || !isValidServerAddress(parsed)) {
    notify({ level: 'error', title: t('server.invalidAddress', { address: raw }) })
    return
  }
  try {
    await launch('client', { server: { host: parsed.host, port: parsed.port } })
    address.value = ''
  } catch (e) {
    notify({ level: 'error', title: getErrorMessage(e) })
  }
}
</script>

<style scoped>
.servers-rail {
  flex-shrink: 0;
  padding: 12px;
  overflow-y: auto;
}

.servers-rail .rail-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 4px;
}
</style>
