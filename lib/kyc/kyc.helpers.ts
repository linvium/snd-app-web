import type { SessionStatus } from '@/types/didit'
import type { KycDbStatus } from '@/types/kyc'
import { formatCreditCount } from '@/lib/billing/billing.helpers'

const USER_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUserIdVendorData(value: string | undefined | null): value is string {
  return typeof value === 'string' && USER_ID_RE.test(value)
}

export type MappedKycStatus = {
  status: KycDbStatus
  verifiedAt: string | null
  rejectedReason: string | null
}

export function mapDiditStatus(status: SessionStatus, now: string): MappedKycStatus | null {
  switch (status) {
    case 'Approved':
      return { status: 'verified', verifiedAt: now, rejectedReason: null }
    case 'Declined':
      return { status: 'rejected', verifiedAt: null, rejectedReason: 'Declined' }
    case 'Expired':
    case 'Abandoned':
    case 'Kyc Expired':
      return { status: 'expired', verifiedAt: null, rejectedReason: null }
    case 'In Progress':
    case 'Not Started':
    case 'In Review':
    case 'Resubmitted':
      return { status: 'in_progress', verifiedAt: null, rejectedReason: null }
    case 'Awaiting User':
      return null
    default: {
      const _exhaustive: never = status
      throw new Error(`Unhandled KYC status: ${_exhaustive}`)
    }
  }
}

export function isTerminalKycStatus(status: KycDbStatus): boolean {
  return status === 'verified' || status === 'rejected' || status === 'expired'
}

/** Do not regress a verified row back to in_progress. Kyc Expired → expired is allowed. */
export function shouldApplyMappedStatus(
  existing: KycDbStatus | null | undefined,
  next: KycDbStatus
): boolean {
  if (existing === 'verified' && next === 'in_progress') return false
  return true
}

export function kycStatusLabel(status: KycDbStatus): string {
  switch (status) {
    case 'verified':
      return 'Identitet potvrđen'
    case 'rejected':
      return 'Verifikacija odbijena'
    case 'expired':
      return 'Verifikacija istekla'
    case 'in_progress':
      return 'Verifikacija u toku'
    case 'pending_payment':
      return 'Čeka se plaćanje'
    case 'not_started':
      return 'Nije započeto'
  }
}

/**
 * Verifying a profile costs one credit, charged only when Didit approves
 * (database trigger `snd_charge_kyc_verification`). Starting needs a credit on
 * the balance; a declined or abandoned attempt costs nothing.
 */
export const KYC_CREDIT_COST = 1

export const KYC_CREDIT_REQUIRED_MESSAGE =
  'Za verifikaciju profila ti je potreban 1 kredit. Kupi kredite pa pokreni verifikaciju.'

export type KycCreditState = { canStart: boolean; text: string }

/** What the verification page says about the credit, given the current balance. */
export function kycCreditState(balance: number | null | undefined): KycCreditState {
  if (balance == null) {
    return { canStart: false, text: 'Verifikacija košta 1 kredit.' }
  }
  if (balance < KYC_CREDIT_COST) {
    return { canStart: false, text: 'Verifikacija košta 1 kredit, a trenutno nemaš kredite.' }
  }
  return {
    canStart: true,
    text: `Verifikacija košta 1 kredit i naplaćuje se tek kada je identitet potvrđen. Stanje: ${formatCreditCount(balance)}.`,
  }
}

