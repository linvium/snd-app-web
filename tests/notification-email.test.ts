import { describe, expect, it } from 'vitest'

import {
  emailChangeErrorMessage,
  needsNotificationEmail,
  normalizeEmail,
  validateEmailCode,
} from '../lib/auth/email-change'

describe('notification email for phone sign-ups', () => {
  it('asks only accounts without an address', () => {
    expect(needsNotificationEmail({ email: null })).toBe(true)
    expect(needsNotificationEmail({ email: '  ' })).toBe(true)
    expect(needsNotificationEmail({ email: 'a@b.rs' })).toBe(false)
    expect(needsNotificationEmail(null)).toBe(false)
    expect(needsNotificationEmail(undefined)).toBe(false)
  })

  it('normalizes the address the same way sign-up does', () => {
    expect(normalizeEmail('  Ana@Example.RS ')).toBe('ana@example.rs')
  })

  it('validates the 6-digit code', () => {
    expect(validateEmailCode('')).toBe('Unesi kod iz mejla.')
    expect(validateEmailCode('12345')).toBe('Kod ima 6 cifara.')
    expect(validateEmailCode('12a456')).toBe('Kod ima 6 cifara.')
    expect(validateEmailCode(' 123456 ')).toBe('')
  })

  it.each([
    [{ code: 'email_exists', message: 'A user with this email address has already been registered' }, 'Ovaj mejl već koristi drugi nalog.'],
    [{ code: 'otp_expired', message: 'Token has expired or is invalid' }, 'Kod nije ispravan ili je istekao. Zatraži novi kod.'],
    [{ status: 429, message: 'email rate limit exceeded' }, 'Previše pokušaja. Sačekaj minut pa pokušaj ponovo.'],
    [{ code: 'email_address_invalid', message: 'Email address is invalid' }, 'Unesi ispravnu email adresu.'],
    [{ message: 'boom' }, 'Nešto nije u redu. Pokušaj ponovo.'],
    [null, 'Nešto nije u redu. Pokušaj ponovo.'],
  ])('maps Supabase errors to Serbian (%#)', (error, expected) => {
    expect(emailChangeErrorMessage(error)).toBe(expected)
  })
})
