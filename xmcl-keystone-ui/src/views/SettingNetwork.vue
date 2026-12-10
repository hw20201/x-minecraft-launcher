<template>
  <SettingCard>
    <!-- Download Source -->
    <div class="d-flex align-center">
      <SettingItemSelect
        v-model="apiSetsPreference"
        class="flex-grow-1"
        :title="''"
        :description="t('setting.useBmclAPIDescription')"
        :items="apiSetItems"
      >
        <template #title>
          {{ t('setting.useBmclAPI') }}
          <a
            class="primary ml-1 underline"
            target="browser"
            href="https://bmclapidoc.bangbang93.com/"
          >
            <v-icon size="small">
              question_mark
            </v-icon>
          </a>
        </template>
      </SettingItemSelect>
      <v-btn
        class="mr-4"
        size="small"
        variant="tonal"
        color="primary"
        :loading="probingApiSets"
        :disabled="probingApiSets"
        data-testid="download-source-speed-test"
        @click="probeAllApiSets"
      >
        <v-icon start size="small">
          speed
        </v-icon>
        {{ t('setting.apiSets.testSpeed') }}
      </v-btn>
    </div>
    <div
      v-if="probeResults.length > 0"
      class="d-flex flex-wrap gap-2 px-4 pb-3"
      data-testid="download-source-speed-results"
    >
      <v-chip
        v-for="(result, index) in rankedProbeResults"
        :key="result.id"
        size="small"
        variant="tonal"
        :color="result.latency === null ? 'error' : index === 0 ? 'success' : undefined"
        :title="result.error"
      >
        {{ result.label }}
        <span class="ml-2 font-weight-medium">
          {{ result.latency === null ? t('setting.apiSets.testFailed') : formatLatency(result.latency) }}
        </span>
      </v-chip>
    </div>

    <v-divider class="my-2" />

    <!-- Proxy Settings -->
    <SettingItemCheckbox
      :title="t('setting.useProxy')"
      :description="t('setting.useProxyDescription')"
      v-model="httpProxyEnabled"
    />
    <v-expand-transition>
      <div v-if="httpProxyEnabled" class="px-4 py-2">
        <div class="d-flex gap-4">
          <v-text-field
            v-model="proxy.host"
            data-testid="settings-proxy-host"
            variant="filled"
            density="compact"
            hide-details
            :label="t('proxy.host')"
            prepend-inner-icon="dns"
            class="flex-grow-1"
          />
          <v-text-field
            v-model="proxy.port"
            class="w-24 flex-grow-0"
            variant="filled"
            density="compact"
            hide-details
            type="number"
            :label="t('proxy.port')"
            prepend-inner-icon="numbers"
          />
        </div>
      </div>
    </v-expand-transition>

    <v-divider class="my-2" />

    <SettingItem :title="t('setting.maxSocketsTitle')" :description="t('setting.maxSocketsDescription')">
      <template #action>
        <v-text-field
          v-model="maxSockets"
          class="w-32"
          variant="filled"
          density="compact"
          hide-details
          type="number"
          :label="t('setting.maxSockets')"
          prepend-inner-icon="speed"
        />
      </template>
    </SettingItem>
  </SettingCard>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { BaseServiceKey } from '@xmcl/runtime-api'
import { useService } from '@/composables'
import SettingItemSelect from '@/components/SettingItemSelect.vue'
import { useDialog } from '../composables/dialog'
import { useSettings } from '../composables/setting'
import SettingCard from '@/components/SettingCard.vue'
import SettingItem from '@/components/SettingItem.vue'
import SettingItemCheckbox from '@/components/SettingItemCheckbox.vue'
import {
  formatLatency,
  getApiSetProbeTargets,
  probeApiSetTargets,
  rankProbeResults,
  type ApiSetProbeResult,
} from '../composables/apiSetLatency'

const {
  proxy, httpProxyEnabled, apiSets,
  apiSetsPreference,
  maxSockets,
} = useSettings()
const { t } = useI18n()
const { probeApiSetLatency } = useService(BaseServiceKey)
const apiSetItems = computed(() =>
  [
    {
      text: t('setting.apiSets.auto'),
      value: '',
    },
    {
      text: t('setting.apiSets.official'),
      value: 'mojang',
    },
  ].concat(
    apiSets.value.map((v) => {
      return {
        text: v.name.toString().toUpperCase(),
        value: v.name,
      }
    })))

const probingApiSets = ref(false)
const probeResults = ref<ApiSetProbeResult[]>([])
const rankedProbeResults = computed(() => rankProbeResults(probeResults.value))
// Increments per probe run so a stale batch can never overwrite newer results.
let probeRun = 0

async function probeAllApiSets() {
  if (probingApiSets.value) return
  probingApiSets.value = true
  const run = ++probeRun
  try {
    const targets = getApiSetProbeTargets(apiSets.value, t('setting.apiSets.official'))
    const results = await probeApiSetTargets(targets, (url) => probeApiSetLatency(url))
    if (run === probeRun) probeResults.value = results
  } finally {
    if (run === probeRun) probingApiSets.value = false
  }
}
const { show } = useDialog('migration')
</script>

<style scoped>
:deep(.transparent-list) {
  background: transparent !important;
}

.v-card {
  transition: all 0.2s ease;
}

.v-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.gap-4 {
  gap: 16px;
}
</style>
