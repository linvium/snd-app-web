/**
 * What SND charges for: listing, paid with credits.
 *
 * Renting is free on the platform - the renter pays the owner directly - so
 * nothing here is about a booking. A credit publishes one listing and unlocks
 * it for good. (Monthly plans existed until 8.12.2026 and were dropped before
 * launch; old orders of kind 'subscription' can still exist in the database.)
 */

export type BillingOrderKind = 'subscription' | 'credits'

export type BillingOrderStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled'

export type CreditTransactionReason =
  | 'purchase'
  | 'listing_unlock'
  | 'kyc_verification'
  | 'grant'
  | 'adjustment'

export interface CreditPack {
  key: string
  name: string
  credits: number
  price_minor: number
  currency: string
  sort_order: number
}

export interface BillingCatalog {
  packs: CreditPack[]
}

export interface CreditTransaction {
  id: string
  delta: number
  reason: CreditTransactionReason
  listing_title: string | null
  created_at: string
}

export interface BillingSummary {
  credit_balance: number
  /** Listings a credit was spent on, or that were live before billing existed. */
  unlocked_listings: number
}

/** One page of the credit history, newest first. */
export interface CreditHistoryPage {
  page: number
  page_size: number
  total: number
  items: CreditTransaction[]
}

export interface BillingOrder {
  token: string
  kind: BillingOrderKind
  status: BillingOrderStatus
  amount_minor: number
  currency: string
  credits: number | null
  item_name: string | null
  provider: string
  last_error: string | null
  expires_at: string
  paid_at: string | null
  created_at: string
}

export interface CreateBillingOrderInput {
  kind: 'credits'
  itemKey: string
}

export interface BillingCheckoutResponse {
  token: string
  /** Where to send the owner: the provider's hosted page, or back to billing in sandbox. */
  url: string
  provider: string
}

export interface ConfirmBillingOrderResponse {
  token: string
  alreadyPaid: boolean
}
