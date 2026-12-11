import { AUTHORITY_DEV } from '@xmcl/runtime-api'
import { describe, expect, it } from 'vitest'
import { shouldShowUnauthenticatedWarning } from '@/composables/unauthenticatedWarning'

describe('unauthenticated warning', () => {
  it('waits until account validation finishes before showing', () => {
    expect(shouldShowUnauthenticatedWarning([], true)).toBe(false)
    expect(shouldShowUnauthenticatedWarning([], false)).toBe(true)
  })

  it('does not show when an offline account already exists', () => {
    expect(shouldShowUnauthenticatedWarning([{ id: 'offline-player', authority: AUTHORITY_DEV }], false)).toBe(false)
  })
})
