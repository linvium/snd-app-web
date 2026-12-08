/**
 * What a payment provider has to do for us, and nothing more.
 *
 * SND charges for listing, not for renting: an order buys a pack of listing
 * credits (monthly plans were dropped before launch, 8.12.2026). Everything
 * downstream of a settled payment - the credits, the confirmation mail - lives
 * in `snd_settle_billing_order` and knows nothing about who collected the
 * money. A provider's job is to open a place where the order can be paid and
 * to tell us afterwards what happened.
 */

export interface CheckoutRequest {
  /** Our order token. Round-trips through the provider as the id we match on. */
  token: string
  /**
   * The credit pack's key (`credit_packs.key`). The provider sells it from its
   * own catalogue under this key, so the same key works in test and live.
   */
  packKey: string
  /** What the order says it costs; the provider's catalogue price must match. */
  amountMinor: number
  /** ISO 4217, as stored on the order (RSD today). */
  currency: string
  customerEmail: string | null
  successUrl: string
  cancelUrl: string
  /** The order's own deadline. A session must never outlive it. */
  expiresAt: Date
}

export interface CheckoutSession {
  sessionId: string
  url: string
}

/** What a webhook turned out to mean, in our vocabulary rather than theirs. */
export type PaymentEventKind = 'paid' | 'failed' | 'expired' | 'ignored'

export interface PaymentEvent {
  kind: PaymentEventKind
  /** Our order token, recovered from the provider's payload when it carries one. */
  token: string | null
  /** The provider's id for the payment (intent or session), for reconciliation. */
  providerReference: string | null
  reason: string | null
  /** For logs only. */
  type: string
}

export interface PaymentProvider {
  readonly name: string
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>
  /**
   * Verify and interpret a webhook. Must throw if the signature does not check
   * out - an unverified webhook is an attacker claiming an order was paid.
   */
  parseWebhook(request: Request, rawBody: string): Promise<PaymentEvent>
}
