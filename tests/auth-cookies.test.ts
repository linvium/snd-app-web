import { describe, expect, it } from 'vitest'

import { isDeadSessionError, isSupabaseAuthCookie } from '../lib/supabase/auth-cookies'

describe('supabase auth cookies', () => {
  it('matches the session cookie and its chunks only', () => {
    expect(isSupabaseAuthCookie('sb-xdthlucvjobsfcknypwe-auth-token')).toBe(true)
    expect(isSupabaseAuthCookie('sb-xdthlucvjobsfcknypwe-auth-token.0')).toBe(true)
    expect(isSupabaseAuthCookie('sb-xdthlucvjobsfcknypwe-auth-token.1')).toBe(true)
    expect(isSupabaseAuthCookie('sb-xdthlucvjobsfcknypwe-auth-token-code-verifier')).toBe(true)
    expect(isSupabaseAuthCookie('snd-locale')).toBe(false)
    expect(isSupabaseAuthCookie('sb-theme')).toBe(false)
  })

  it('treats a revoked session as dead but keeps it on network errors', () => {
    expect(isDeadSessionError({ status: 403, code: 'session_not_found' })).toBe(true)
    expect(isDeadSessionError({ status: 400, code: 'user_banned' })).toBe(true)
    expect(isDeadSessionError({ status: 401 })).toBe(true)
    expect(isDeadSessionError({ status: 0, name: 'AuthRetryableFetchError' })).toBe(false)
    expect(isDeadSessionError({ status: 500 })).toBe(false)
    expect(isDeadSessionError(null)).toBe(false)
  })
})
