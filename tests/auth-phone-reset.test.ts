import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = {
  signInWithOtp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  resend: vi.fn(),
}

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth }) }))

import { authService, isUnknownAccountError } from '@/lib/auth/auth.service'

beforeEach(() => {
  auth.signInWithOtp.mockReset().mockResolvedValue({ error: null })
  auth.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null })
  auth.resend.mockReset().mockResolvedValue({ error: null })
})

describe('password reset by phone', () => {
  it('sends an SMS code without creating an account for an unknown number', async () => {
    await authService.resetPassword({ phone: '+381641234567' })
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      phone: '+381641234567',
      options: { shouldCreateUser: false },
    })
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('does not reveal whether the number has an account', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { message: 'Signups not allowed for otp' } })
    await expect(authService.resetPassword({ phone: '+381600000000' })).resolves.toBeUndefined()
  })

  it('surfaces real failures (rate limit, SMS provider down)', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { message: 'Too many requests', status: 429 } })
    await expect(authService.resetPassword({ phone: '+381641234567' })).rejects.toMatchObject({ status: 429 })
  })

  it('resends the reset code by SMS, not as a sign-up confirmation', async () => {
    await authService.resendOtp({ flowType: 'reset', phone: '+381641234567' })
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(1)
    expect(auth.resend).not.toHaveBeenCalled()
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('keeps the email reset path as it was', async () => {
    await authService.resetPassword({ email: ' Mitch@Example.com ' })
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('mitch@example.com')
    expect(auth.signInWithOtp).not.toHaveBeenCalled()
  })
})

describe('isUnknownAccountError', () => {
  it.each([
    [{ message: 'Signups not allowed for otp' }, true],
    [{ code: 'otp_disabled', message: '' }, true],
    [{ message: 'User not found' }, true],
    [{ message: 'Too many requests' }, false],
    [{ message: 'Error sending sms' }, false],
  ])('%o -> %s', (error, expected) => {
    expect(isUnknownAccountError(error)).toBe(expected)
  })
})
