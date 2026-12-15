import { describe, expect, it } from 'vitest'

import {
  bookingStatusPill,
  ticketStatusPill,
  conversationMatchesQuery,
  conversationTabCounts,
  filterConversations,
  isOpenRequestStatus,
} from '@/lib/messages'
import { bookingSteps, formatTicketDate } from '@/lib/messages/booking-steps'
import type { ConversationBookingSummary } from '@/types/message'

type Row = {
  id: string
  unread_count: number
  booking: { status: string } | null
  listing: { title: string }
  other_party: { display_name: string }
  last_message_preview: string | null
}

const rows: Row[] = [
  {
    id: 'a',
    unread_count: 2,
    booking: { status: 'requested' },
    listing: { title: 'Brener XH345' },
    other_party: { display_name: 'Andrej M.' },
    last_message_preview: 'Javi se na telefon',
  },
  {
    id: 'b',
    unread_count: 0,
    booking: { status: 'rated' },
    listing: { title: 'Merdevine 3m' },
    other_party: { display_name: 'Sanja K.' },
    last_message_preview: 'Hvala!',
  },
  {
    id: 'c',
    unread_count: 1,
    booking: null,
    listing: { title: 'Šator za 4' },
    other_party: { display_name: 'Dejan J.' },
    last_message_preview: null,
  },
]

describe('bookingStatusPill', () => {
  it('maps every booking status the schema allows', () => {
    expect(bookingStatusPill('requested')).toEqual({ label: 'Zahtev čeka odgovor', tone: 'wait' })
    expect(bookingStatusPill('booked')?.tone).toBe('ok')
    expect(bookingStatusPill('picked_up')?.tone).toBe('ok')
    expect(bookingStatusPill('returned')?.tone).toBe('done')
    expect(bookingStatusPill('rated')?.tone).toBe('done')
    expect(bookingStatusPill('cancelled_by_owner')?.tone).toBe('late')
    expect(bookingStatusPill(null)).toBeNull()
    expect(bookingStatusPill('nešto_novo')).toBeNull()
  })

  it('knows nothing about the payment states that no longer exist', () => {
    expect(bookingStatusPill('accepted')).toBeNull()
    expect(bookingStatusPill('payment_failed')).toBeNull()
  })
})

describe('ticketStatusPill', () => {
  it('tells the owner the request is waiting on them', () => {
    expect(ticketStatusPill('requested', 'owner')).toEqual({ label: 'Čeka potvrdu', tone: 'wait' })
  })

  it('keeps the inbox wording for the renter', () => {
    expect(ticketStatusPill('requested', 'renter')).toEqual({
      label: 'Zahtev čeka odgovor',
      tone: 'wait',
    })
  })

  it('reads a booked reservation the same for both sides - nobody owes a payment', () => {
    expect(ticketStatusPill('booked', 'renter')).toEqual({ label: 'Rezervisano', tone: 'ok' })
    expect(ticketStatusPill('booked', 'owner')).toEqual({ label: 'Rezervisano', tone: 'ok' })
  })
})

describe('isOpenRequestStatus', () => {
  it('is true only while the owner still has to answer', () => {
    expect(isOpenRequestStatus('requested')).toBe(true)
    expect(isOpenRequestStatus('booked')).toBe(false)
    expect(isOpenRequestStatus(undefined)).toBe(false)
  })
})

describe('conversationMatchesQuery', () => {
  it('searches the party, the listing and the preview', () => {
    expect(conversationMatchesQuery(rows[0], '')).toBe(true)
    expect(conversationMatchesQuery(rows[0], 'brener')).toBe(true)
    expect(conversationMatchesQuery(rows[0], 'andrej')).toBe(true)
    expect(conversationMatchesQuery(rows[0], 'telefon')).toBe(true)
    expect(conversationMatchesQuery(rows[0], 'kamera')).toBe(false)
  })

  it('survives a null preview', () => {
    expect(conversationMatchesQuery(rows[2], 'šator')).toBe(true)
  })
})

describe('filterConversations', () => {
  it('filters by tab', () => {
    expect(filterConversations(rows, 'all').map((row) => row.id)).toEqual(['a', 'b', 'c'])
    expect(filterConversations(rows, 'unread').map((row) => row.id)).toEqual(['a', 'c'])
    expect(filterConversations(rows, 'requests').map((row) => row.id)).toEqual(['a'])
  })

  it('combines tab and query', () => {
    expect(filterConversations(rows, 'unread', 'šator').map((row) => row.id)).toEqual(['c'])
    expect(filterConversations(rows, 'requests', 'sanja')).toEqual([])
  })
})

describe('conversationTabCounts', () => {
  it('counts each tab', () => {
    expect(conversationTabCounts(rows)).toEqual({ all: 3, unread: 2, requests: 1 })
  })
})

describe('formatTicketDate', () => {
  it('returns null for missing or broken dates', () => {
    expect(formatTicketDate(null)).toBeNull()
    expect(formatTicketDate('nije-datum')).toBeNull()
  })

  it('formats an ISO date', () => {
    expect(formatTicketDate('2026-08-22')).toContain('22')
  })
})

describe('bookingSteps', () => {
  const booking = (overrides: Partial<ConversationBookingSummary>): ConversationBookingSummary => ({
    id: 'b1',
    reference: 'SND123',
    start_date: '2026-08-22',
    end_date: '2026-08-23',
    days_count: 2,
    status: 'requested',
    rental_price_minor: 2400,
    requested_at: '2026-08-19T17:10:00.000Z',
    accepted_at: null,
    booked_at: null,
    picked_up_at: null,
    returned_at: null,
    rated_at: null,
    viewer_has_reviewed: false,
    ...overrides,
  })

  it('has no steps without a booking', () => {
    expect(bookingSteps(null)).toEqual([])
  })

  it('marks the owner confirmation as the live step while requested', () => {
    const steps = bookingSteps(booking({ status: 'requested' }))
    expect(steps.map((step) => step.state)).toEqual(['done', 'current', 'todo', 'todo', 'todo'])
    expect(steps.map((step) => step.title)).toEqual([
      'Zahtev poslat',
      'Potvrda vlasnika',
      'Preuzeto',
      'Vraćeno',
      'Ocenjeno',
    ])
    expect(steps[1].detail).toBe('Čeka odgovor')
  })

  it('shows whose turn it is while the owner\'s date proposal is pending', () => {
    const proposed = booking({
      status: 'requested',
      proposed_start_date: '2026-12-29',
      proposed_end_date: '2026-12-30',
    })
    const owner = bookingSteps(proposed, { viewerRole: 'owner' })
    expect(owner[1].title).toBe('Odgovor zakupca')
    expect(owner[1].detail).toMatch(/^Predlog: /)
    expect(owner[1].state).toBe('current')
    const renter = bookingSteps(proposed, { viewerRole: 'renter' })
    expect(renter[1].title).toBe('Tvoj odgovor na predlog')
  })

  it('has no payment step anywhere in the lifecycle', () => {
    for (const status of ['requested', 'booked', 'picked_up', 'returned', 'rated']) {
      const titles = bookingSteps(booking({ status })).map((step) => `${step.title} ${step.detail ?? ''}`)
      expect(titles.join(' ')).not.toMatch(/plać|uplat/i)
    }
  })

  it('addresses the owner on their own pending confirmation', () => {
    const steps = bookingSteps(booking({ status: 'requested' }), { viewerRole: 'owner' })
    expect(steps[1].title).toBe('Tvoja potvrda')
    expect(steps[1].detail).toMatch(/^Ističe za |^Istekao$/)
  })

  it('goes straight to booked once the owner accepts', () => {
    const steps = bookingSteps(
      booking({
        status: 'booked',
        accepted_at: '2026-08-19T18:00:00.000Z',
        booked_at: '2026-08-19T18:00:00.000Z',
      })
    )
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'current', 'todo', 'todo'])
    expect(steps[1].title).toBe('Rezervisano')
    expect(steps[1].detail).not.toBe('Potvrđeno')
  })

  it('advances through the reservation', () => {
    expect(bookingSteps(booking({ status: 'picked_up' })).map((step) => step.state)).toEqual([
      'done',
      'done',
      'done',
      'current',
      'todo',
    ])
    expect(bookingSteps(booking({ status: 'returned' })).map((step) => step.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'current',
    ])
    expect(bookingSteps(booking({ status: 'returned' }))[4].detail).toBe('Ostavite ocene')
  })

  it('stops at two steps when the request is closed', () => {
    const steps = bookingSteps(booking({ status: 'declined' }))
    expect(steps).toHaveLength(2)
    expect(steps[1].title).toBe('Zahtev je zatvoren')
    expect(steps[1].detail).toBe('Odbijen')
  })

  it('completes every step once both reviews are published', () => {
    const steps = bookingSteps(booking({ status: 'rated', reviews_published: true }))
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'done', 'done', 'done'])
  })

  it('keeps the review step open until the other side has rated too', () => {
    const mine = bookingSteps(booking({ status: 'rated', viewer_has_reviewed: true }))
    expect(mine[4].state).toBe('current')
    expect(mine[4].detail).toBe('Čeka drugu ocenu')
    const theirs = bookingSteps(booking({ status: 'rated', viewer_has_reviewed: false }))
    expect(theirs[4].detail).toBe('Čeka tvoju ocenu')
  })
})
