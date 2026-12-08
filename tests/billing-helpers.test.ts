import { describe, expect, it } from 'vitest'

import {
  creditPackSavingsPercent,
  creditTransactionLabel,
  creditUnitPriceMinor,
  formatBillingDate,
  formatCreditCount,
  formatCreditDelta,
  formatListingCount,
  isCreditLadderValid,
  isListingLimitDbError,
  CREDIT_HISTORY_PAGE_SIZE,
  creditHistoryPageCount,
  LISTING_LIMIT_MESSAGE,
  parseBillingOrderInput,
  parseHistoryPage,
  publishEntitlement,
  publishEntitlementCopy,
} from '@/lib/billing/billing.helpers'
import type { BillingSummary, CreditPack } from '@/types/billing'

// The packs the billing migration seeds.
const PACKS: CreditPack[] = [
  { key: 'single', name: '1 kredit', credits: 1, price_minor: 15000, currency: 'RSD', sort_order: 1 },
  { key: 'pack_10', name: '10 kredita', credits: 10, price_minor: 120000, currency: 'RSD', sort_order: 2 },
  { key: 'pack_25', name: '25 kredita', credits: 25, price_minor: 250000, currency: 'RSD', sort_order: 3 },
  { key: 'pack_50', name: '50 kredita', credits: 50, price_minor: 400000, currency: 'RSD', sort_order: 4 },
]

function summary(overrides: Partial<BillingSummary> = {}): BillingSummary {
  return {
    credit_balance: 0,
    unlocked_listings: 0,
    ...overrides,
  }
}

describe('credit packs', () => {
  it('prices one credit in each pack', () => {
    expect(PACKS.map(creditUnitPriceMinor)).toEqual([15000, 12000, 10000, 8000])
  })

  it('makes a bigger pack cheaper per credit - 50 credits beat 10', () => {
    const ten = PACKS.find((pack) => pack.credits === 10)!
    const fifty = PACKS.find((pack) => pack.credits === 50)!
    expect(creditUnitPriceMinor(fifty)).toBeLessThan(creditUnitPriceMinor(ten))
    expect(isCreditLadderValid(PACKS)).toBe(true)
  })

  it('shows the saving against a single credit, and none on the single credit itself', () => {
    expect(PACKS.map((pack) => creditPackSavingsPercent(pack, PACKS))).toEqual([null, 20, 33, 47])
  })

  it('rejects a price list where a bigger pack is not cheaper per credit', () => {
    const broken = PACKS.map((pack) =>
      pack.credits === 50 ? { ...pack, price_minor: 600000 } : pack
    )
    expect(isCreditLadderValid(broken)).toBe(false)
    expect(creditPackSavingsPercent(broken[3], broken)).toBe(20)
  })

  it('does not care which order the packs arrive in', () => {
    expect(isCreditLadderValid([...PACKS].reverse())).toBe(true)
  })
})

describe('publishEntitlement (credits only, 8.12.2026)', () => {
  it('spends a credit when there is one', () => {
    const entitlement = publishEntitlement(summary({ credit_balance: 4 }))
    expect(entitlement).toEqual({ kind: 'credit', balance: 4 })
    expect(publishEntitlementCopy(entitlement)).toBe(
      'Objava troši 1 kredit. Posle objave ostaje ti 3 kredita.'
    )
    expect(publishEntitlement(summary({ credit_balance: 1 }))).toEqual({ kind: 'credit', balance: 1 })
  })

  it('has nothing to publish with without credits, and never mentions a plan', () => {
    const entitlement = publishEntitlement(summary())
    expect(entitlement).toEqual({ kind: 'none' })
    expect(publishEntitlementCopy(entitlement)).toMatch(/Kupi kredit/)
    expect(publishEntitlementCopy(entitlement)).not.toMatch(/pretplat|paket/i)
    expect(LISTING_LIMIT_MESSAGE).not.toMatch(/pretplat/i)
  })
})

describe('Serbian counts', () => {
  it('agrees for credits', () => {
    expect(formatCreditCount(1)).toBe('1 kredit')
    expect(formatCreditCount(2)).toBe('2 kredita')
    expect(formatCreditCount(5)).toBe('5 kredita')
    expect(formatCreditCount(11)).toBe('11 kredita')
    expect(formatCreditCount(21)).toBe('21 kredit')
    expect(formatCreditCount(0)).toBe('0 kredita')
  })

  it('agrees for listings', () => {
    expect(formatListingCount(1)).toBe('1 oglas')
    expect(formatListingCount(5)).toBe('5 oglasa')
    expect(formatListingCount(20)).toBe('20 oglasa')
    expect(formatListingCount(61)).toBe('61 oglas')
  })
})

describe('parseBillingOrderInput', () => {
  it('accepts a credit pack by key, and no longer a subscription plan', () => {
    expect(parseBillingOrderInput({ kind: 'subscription', itemKey: 'standard' })).toBeNull()
    expect(parseBillingOrderInput({ kind: 'credits', itemKey: 'pack_50' })).toEqual({
      kind: 'credits',
      itemKey: 'pack_50',
    })
  })

  it('refuses anything else, including an amount the client made up', () => {
    expect(parseBillingOrderInput(null)).toBeNull()
    expect(parseBillingOrderInput({ kind: 'booking', itemKey: 'standard' })).toBeNull()
    expect(parseBillingOrderInput({ kind: 'credits' })).toBeNull()
    expect(parseBillingOrderInput({ kind: 'credits', itemKey: "pack'; drop" })).toBeNull()
    expect(parseBillingOrderInput({ kind: 'credits', itemKey: 'pack_10', amount: 1 })).toEqual({
      kind: 'credits',
      itemKey: 'pack_10',
    })
  })
})

describe('isListingLimitDbError', () => {
  it('recognises the trigger refusing a publish', () => {
    expect(isListingLimitDbError({ message: 'LISTING_LIMIT_REACHED' })).toBe(true)
    expect(isListingLimitDbError({ message: 'duplicate key value' })).toBe(false)
    expect(isListingLimitDbError(null)).toBe(false)
  })
})

describe('dates and history', () => {
  it('formats a billing date the same in every time zone', () => {
    expect(formatBillingDate('2026-10-14T10:00:00.000Z')).toBe('14.10.2026.')
    expect(formatBillingDate(null)).toBeNull()
    expect(formatBillingDate('nije-datum')).toBeNull()
  })

  it('labels each kind of credit movement', () => {
    expect(creditTransactionLabel({ reason: 'purchase', listing_title: null })).toBe('Kupljeni krediti')
    expect(creditTransactionLabel({ reason: 'listing_unlock', listing_title: 'Bušilica' })).toBe(
      'Objava: Bušilica'
    )
    expect(creditTransactionLabel({ reason: 'listing_unlock', listing_title: null })).toBe('Objava oglasa')
    expect(formatCreditDelta(10)).toBe('+10')
    expect(formatCreditDelta(-1)).toBe('-1')
  })
})

describe('credit history paging', () => {
  it('shows five movements a page', () => {
    expect(CREDIT_HISTORY_PAGE_SIZE).toBe(5)
  })

  it('counts pages, with one page even for an empty history', () => {
    expect(creditHistoryPageCount(0)).toBe(1)
    expect(creditHistoryPageCount(5)).toBe(1)
    expect(creditHistoryPageCount(6)).toBe(2)
    expect(creditHistoryPageCount(23)).toBe(5)
    expect(creditHistoryPageCount(23, 10)).toBe(3)
  })

  it('accepts only a sensible page number from the URL', () => {
    expect(parseHistoryPage('3')).toBe(3)
    expect(parseHistoryPage(null)).toBe(1)
    expect(parseHistoryPage('0')).toBe(1)
    expect(parseHistoryPage('-2')).toBe(1)
    expect(parseHistoryPage('1.5')).toBe(1)
    expect(parseHistoryPage('abc')).toBe(1)
    expect(parseHistoryPage('999999')).toBe(1)
  })
})
