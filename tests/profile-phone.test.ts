import { describe, expect, it } from 'vitest'

import { isValidPhone, normalizePhone, phoneLocalPart, splitPhone } from '@/lib/profiles'

describe('profile phone - Serbia or BiH, like sign-up (8.12.2026)', () => {
  it('splits a stored number into calling code and local part', () => {
    expect(splitPhone('+381641234567')).toEqual({ countryCode: '+381', local: '641234567' })
    expect(splitPhone('+38766266003')).toEqual({ countryCode: '+387', local: '66266003' })
    expect(splitPhone(null)).toEqual({ countryCode: '+381', local: '' })
    expect(phoneLocalPart('+38766266003')).toBe('66266003')
  })

  it('accepts a BiH number entered with the +387 code', () => {
    const e164 = normalizePhone('066266003', '+387')
    expect(e164).toBe('+38766266003')
    expect(isValidPhone(e164)).toBe(true)
    expect(isValidPhone(normalizePhone('641234567', '+381'))).toBe(true)
  })
})
