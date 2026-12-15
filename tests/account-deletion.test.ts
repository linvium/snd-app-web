import { describe, expect, it } from 'vitest'

import {
  type AccountDeletionPreview,
  blockedReason,
  deletionErrorMessage,
  deletionWarnings,
  isDeleteConfirmed,
} from '../lib/profiles/account-deletion'
import { managerSubpageTitle, SETTINGS_DELETE_ACCOUNT } from '../lib/profiles/profile.nav'

const base: AccountDeletionPreview = {
  active_bookings: 0,
  pending_requests: 0,
  listings: 0,
  credits: 0,
  can_delete: true,
}

describe('account deletion', () => {
  it('blocks while a booking is active', () => {
    expect(blockedReason(base)).toBeNull()
    expect(blockedReason({ ...base, active_bookings: 1, can_delete: false })).toContain('1 aktivnu rezervaciju')
    expect(blockedReason({ ...base, active_bookings: 3, can_delete: false })).toContain('3 aktivne rezervacije')
    expect(blockedReason({ ...base, active_bookings: 5, can_delete: false })).toContain('5 aktivnih rezervacija')
  })

  it('warns that credits are lost', () => {
    const [first] = deletionWarnings({ ...base, credits: 10 })
    expect(first).toBe('Imaš 10 neiskorišćenih kredita. Brisanjem naloga krediti propadaju i ne vraćaju se.')
    expect(deletionWarnings({ ...base, credits: 1 })[0]).toContain('1 neiskorišćen kredit')
    expect(deletionWarnings({ ...base, credits: 2 })[0]).toContain('2 neiskorišćena kredita')
  })

  it('lists credits, listings and open requests, nothing when there is nothing to lose', () => {
    expect(deletionWarnings(base)).toEqual([])
    const all = deletionWarnings({ ...base, credits: 1, listings: 2, pending_requests: 1 })
    expect(all).toHaveLength(3)
    expect(all.join(' ')).not.toContain('pretplat')
    expect(all[1]).toBe('2 oglasa će biti uklonjena.')
    expect(all[2]).toBe('1 otvoren zahtev će biti zatvoren.')
  })

  it('needs the confirmation word', () => {
    expect(isDeleteConfirmed('OBRIŠI')).toBe(true)
    expect(isDeleteConfirmed('  obriši ')).toBe(true)
    expect(isDeleteConfirmed('obrisi')).toBe(true)
    expect(isDeleteConfirmed('obr')).toBe(false)
    expect(isDeleteConfirmed('')).toBe(false)
  })

  it('maps edge function errors', () => {
    expect(deletionErrorMessage('ACTIVE_BOOKINGS')).toContain('aktivnu rezervaciju')
    expect(deletionErrorMessage('PAYMENTS_UNAVAILABLE')).toContain('ne može da se obriše')
    expect(deletionErrorMessage(undefined)).toBe('Nalog nije obrisan. Pokušaj ponovo.')
  })

  it('has a mobile header title', () => {
    expect(managerSubpageTitle(SETTINGS_DELETE_ACCOUNT)).toBe('Obriši nalog')
  })
})
