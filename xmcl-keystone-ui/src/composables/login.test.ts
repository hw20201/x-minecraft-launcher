import { AUTHORITY_DEV, AUTHORITY_MICROSOFT } from '@xmcl/runtime-api'
import * as vue from 'vue'
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  settingsKey: Symbol('settings'),
  userKey: Symbol('user'),
  state: { value: { developerMode: false } as { developerMode: boolean } },
  users: { value: [] as Array<{ authority: string }> },
}))

vi.mock('@/composables/setting', () => ({ kSettingsState: h.settingsKey }))
vi.mock('@/composables/user', () => ({ kUserContext: h.userKey }))
vi.mock('@/util/inject', () => ({
  injection: (key: symbol) => (key === h.settingsKey ? { state: h.state } : { users: h.users }),
}))

import { useAllowThirdparty, useAuthorityItems } from './login'

// The composable relies on the repo's auto-imports, which the test runner does
// not inject.
vi.stubGlobal('computed', vue.computed)
vi.stubGlobal('useI18n', () => ({ t: (key: string) => key }))

const thirdParty = 'https://littleskin.cn/api/yggdrasil'
const authorities = [
  { authority: AUTHORITY_MICROSOFT },
  { authority: AUTHORITY_DEV },
  { authority: thirdParty, authlibInjector: { meta: { serverName: 'LittleSkin' } } },
]

function values() {
  return useAuthorityItems(ref(authorities as any)).value.map((item) => item.value)
}

function useStrictLocale(locale: string) {
  // Must be constructible: the composable calls `new Intl.NumberFormat()`.
  vi.spyOn(Intl, 'NumberFormat').mockImplementation(function () {
    return { resolvedOptions: () => ({ locale }) } as any
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  h.state.value = { developerMode: false }
  h.users.value = []
})

describe('authority list gating', () => {
  it('keeps the offline entry in a strict locale but hides third-party services', () => {
    useStrictLocale('en-US')
    expect(values()).toEqual([AUTHORITY_MICROSOFT, AUTHORITY_DEV])
  })

  it('shows every authority outside the strict locales', () => {
    useStrictLocale('zh-CN')
    expect(values()).toEqual([AUTHORITY_MICROSOFT, AUTHORITY_DEV, thirdParty])
  })

  it('shows every authority once a Microsoft account exists or developer mode is on', () => {
    useStrictLocale('en-US')
    h.users.value = [{ authority: AUTHORITY_MICROSOFT }]
    expect(useAllowThirdparty().value).toBe(true)
    expect(values()).toEqual([AUTHORITY_MICROSOFT, AUTHORITY_DEV, thirdParty])

    h.users.value = []
    h.state.value = { developerMode: true }
    expect(useAllowThirdparty().value).toBe(true)
  })
})
