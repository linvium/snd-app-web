import { describe, expect, it } from 'vitest'

import { creditTransactionLabel } from '@/lib/billing/billing.helpers'
import {
  KYC_CREDIT_COST,
  KYC_CREDIT_REQUIRED_MESSAGE,
  kycCreditState,
} from '@/lib/kyc/kyc.helpers'

describe('kycCreditState', () => {
  it('costs one credit', () => {
    expect(KYC_CREDIT_COST).toBe(1)
  })

  it('blocks the start while the balance is unknown', () => {
    expect(kycCreditState(undefined)).toEqual({ canStart: false, text: 'Verifikacija košta 1 kredit.' })
    expect(kycCreditState(null).canStart).toBe(false)
  })

  it('blocks the start without a credit', () => {
    const state = kycCreditState(0)
    expect(state.canStart).toBe(false)
    expect(state.text).toContain('nemaš kredite')
  })

  it('lets the owner start with a credit and says it is charged on approval', () => {
    expect(kycCreditState(1)).toEqual({
      canStart: true,
      text: 'Verifikacija košta 1 kredit i naplaćuje se tek kada je identitet potvrđen. Stanje: 1 kredit.',
    })
    expect(kycCreditState(5).text).toContain('Stanje: 5 kredita.')
  })

  it('tells the user what to do when the server refuses for lack of credit', () => {
    expect(KYC_CREDIT_REQUIRED_MESSAGE).toContain('Kupi kredite')
  })
})

describe('credit history label for verification', () => {
  it('names the verification charge', () => {
    expect(creditTransactionLabel({ reason: 'kyc_verification', listing_title: null })).toBe(
      'Verifikacija profila'
    )
  })
})
