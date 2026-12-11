import { AUTHORITY_DEV, AUTHORITY_MICROSOFT } from '@xmcl/runtime-api'
import { describe, expect, it } from 'vitest'
import { isAuthorityVisible } from './login'

describe('login authority visibility', () => {
  it('keeps the built-in offline account visible when third-party services are restricted', () => {
    expect(isAuthorityVisible(AUTHORITY_DEV, false)).toBe(true)
  })

  it('keeps Microsoft visible when third-party services are restricted', () => {
    expect(isAuthorityVisible(AUTHORITY_MICROSOFT, false)).toBe(true)
  })

  it('continues to hide custom authentication services when third-party services are restricted', () => {
    expect(isAuthorityVisible('https://auth.example.com', false)).toBe(false)
  })

  it('shows custom authentication services when third-party services are allowed', () => {
    expect(isAuthorityVisible('https://auth.example.com', true)).toBe(true)
  })
})
