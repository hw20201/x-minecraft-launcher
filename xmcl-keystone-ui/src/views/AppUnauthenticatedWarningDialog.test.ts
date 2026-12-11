import { AUTHORITY_DEV } from '@xmcl/runtime-api'
import { describe, expect, it } from 'vitest'
import { shouldShowUnauthenticatedWarning } from '@/composables/unauthenticatedWarning'

describe('unauthenticated warning', () => {
  it('shows only after account state has finished loading and no account exists', () => {
    expect(shouldShowUnauthenticatedWarning([], true)).toBe(false)
    expect(shouldShowUnauthenticatedWarning([], false)).toBe(true)
  })

  it('does not show after an offline account has been saved', () => {
    expect(shouldShowUnauthenticatedWarning([{ id: 'offline-player', authority: AUTHORITY_DEV }], false)).toBe(false)
  })
})
