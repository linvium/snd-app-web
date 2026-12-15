/**
 * Account deletion (soft delete, decision 8.12.2026). Pure helpers for the
 * confirmation screen; the deletion itself is the account-delete edge function.
 */

export const DELETE_CONFIRM_WORD = 'OBRIŠI'

export interface AccountDeletionPreview {
  active_bookings: number
  pending_requests: number
  listings: number
  credits: number
  can_delete: boolean
}

/** Typed confirmation; case and surrounding spaces do not matter, "OBRISI" counts too. */
export function isDeleteConfirmed(input: string): boolean {
  const value = input.trim().toUpperCase()
  return value === DELETE_CONFIRM_WORD || value === 'OBRISI'
}

function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export function blockedReason(preview: AccountDeletionPreview): string | null {
  if (preview.can_delete) return null
  const n = preview.active_bookings
  return `Imaš ${n} ${plural(n, 'aktivnu rezervaciju', 'aktivne rezervacije', 'aktivnih rezervacija')}. Nalog možeš da obrišeš kada se ${n === 1 ? 'završi' : 'završe'} (stvar vraćena) ili dogovorite otkazivanje.`
}

/** What will be lost, in the order the user should read it. */
export function deletionWarnings(preview: AccountDeletionPreview): string[] {
  const out: string[] = []
  if (preview.credits > 0) {
    const n = preview.credits
    out.push(`Imaš ${n} ${plural(n, 'neiskorišćen kredit', 'neiskorišćena kredita', 'neiskorišćenih kredita')}. Brisanjem naloga krediti propadaju i ne vraćaju se.`)
  }
  if (preview.listings > 0) {
    const n = preview.listings
    out.push(`${n} ${plural(n, 'oglas će biti uklonjen', 'oglasa će biti uklonjena', 'oglasa će biti uklonjeno')}.`)
  }
  if (preview.pending_requests > 0) {
    const n = preview.pending_requests
    out.push(`${n} ${plural(n, 'otvoren zahtev će biti zatvoren', 'otvorena zahteva će biti zatvorena', 'otvorenih zahteva će biti zatvoreno')}.`)
  }
  return out
}

export function deletionErrorMessage(code: string | undefined): string {
  switch (code) {
    case 'ACTIVE_BOOKINGS':
      return 'Imaš aktivnu rezervaciju. Nalog možeš da obrišeš kada se ona završi.'
    case 'PAYMENTS_UNAVAILABLE':
      return 'Nalog trenutno ne može da se obriše. Pokušaj ponovo za nekoliko minuta.'
    case 'UNAUTHENTICATED':
      return 'Prijavi se ponovo pa pokušaj još jednom.'
    default:
      return 'Nalog nije obrisan. Pokušaj ponovo.'
  }
}
