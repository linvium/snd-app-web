import { describe, expect, it } from 'vitest'

import {
  conversationPartyLabel,
  conversationsForListing,
  listingContactActionsPending,
  resolveListingConversationId,
  DELETED_MESSAGE_LABEL,
  canMutateTextMessage,
  isOwnTextMessage,
  formatConversationTime,
  formatMessageClock,
  formatMessageDayLabel,
  isBookingRequestType,
  messageDayKey,
  messagePresentation,
  requestCardDatesLabel,
  shouldShowQuickReplies,
  shouldSubmitComposerOnEnter,
  sortConversationsForInbox,
  unreadMessageTotal,
  visibleMessageBody,
  withDeletedMessage,
  withEditedBody,
} from '@/lib/messages/messages.helpers'

describe('messagePresentation', () => {
  it('renders a request card for the spec system type with a null sender', () => {
    expect(
      messagePresentation({ type: 'system_booking_requested', sender_id: null })
    ).toBe('request_card')
  })

  it('still treats the legacy booking_request alias as a card', () => {
    expect(messagePresentation({ type: 'booking_request', sender_id: null })).toBe('request_card')
  })

  it('renders a bubble for a text message', () => {
    expect(
      messagePresentation({ type: 'text', sender_id: '11111111-1111-4111-8111-111111111111' })
    ).toBe('text_bubble')
  })

  it('renders an owner response as a bubble when it has a sender', () => {
    expect(
      messagePresentation({
        type: 'booking_accepted',
        sender_id: '11111111-1111-4111-8111-111111111111',
      })
    ).toBe('text_bubble')
    expect(
      messagePresentation({
        type: 'booking_declined',
        sender_id: '11111111-1111-4111-8111-111111111111',
      })
    ).toBe('text_bubble')
  })

  it('keeps a booking status without a sender as a system notice', () => {
    expect(messagePresentation({ type: 'booking_accepted', sender_id: null })).toBe('system')
  })

  it('knows the spec type is a booking request', () => {
    expect(isBookingRequestType('system_booking_requested')).toBe(true)
    expect(isBookingRequestType('text')).toBe(false)
  })
})

describe('conversationPartyLabel', () => {
  it('prefers a display name', () => {
    expect(
      conversationPartyLabel(
        { display_name: 'Ana P.', first_name: 'Ana', last_name: 'Petrović' },
        'ana@snd.rs'
      )
    ).toBe('Ana P.')
  })

  it('builds first name plus last initial when display name is missing', () => {
    expect(
      conversationPartyLabel(
        { display_name: null, first_name: 'Ana', last_name: 'Petrović' },
        'ana@snd.rs'
      )
    ).toBe('Ana P.')
  })

  it('falls back to email when the profile has no name', () => {
    expect(
      conversationPartyLabel({ display_name: null, first_name: null, last_name: null }, 'ana@snd.rs')
    ).toBe('ana@snd.rs')
    expect(conversationPartyLabel(null, 'ana@snd.rs')).toBe('ana@snd.rs')
    expect(
      conversationPartyLabel({ display_name: '  ', first_name: null, last_name: null }, 'ana@snd.rs')
    ).toBe('ana@snd.rs')
  })

  it('uses Korisnik only when name and email are both missing', () => {
    expect(conversationPartyLabel(null, null)).toBe('Korisnik')
  })
})

describe('requestCardDatesLabel', () => {
  it('says dates were not chosen when they are missing', () => {
    expect(requestCardDatesLabel(null, null)).toBe('Datumi nisu izabrani.')
  })

  it('formats a range without a price', () => {
    const label = requestCardDatesLabel('2026-08-20', '2026-08-22')
    expect(label).toContain('20')
    expect(label).toContain('22')
    expect(label).not.toMatch(/ukupno|RSD|od /i)
  })
})

describe('unreadMessageTotal', () => {
  it('sums unread counts', () => {
    expect(unreadMessageTotal([])).toBe(0)
    expect(unreadMessageTotal([0, 2, 1])).toBe(3)
  })
})

describe('conversationsForListing', () => {
  it('keeps only rows for that listing', () => {
    const rows = [
      { id: 'a', listing: { id: '11111111-1111-4111-8111-111111111111' } },
      { id: 'b', listing: { id: '22222222-2222-4222-8222-222222222222' } },
    ]
    expect(conversationsForListing(rows, '11111111-1111-4111-8111-111111111111').map((row) => row.id)).toEqual([
      'a',
    ])
  })
})

describe('resolveListingConversationId', () => {
  it('keeps the server id until the client fetch settles', () => {
    expect(
      resolveListingConversationId({
        fetchedId: undefined,
        fetchSettled: false,
        fetchFailed: false,
        initialId: 'conv-1',
      })
    ).toBe('conv-1')
  })

  it('uses the fetched id once the list has loaded', () => {
    expect(
      resolveListingConversationId({
        fetchedId: 'conv-2',
        fetchSettled: true,
        fetchFailed: false,
        initialId: 'conv-1',
      })
    ).toBe('conv-2')
  })

  it('clears the id when the list loaded and there is no conversation', () => {
    expect(
      resolveListingConversationId({
        fetchedId: undefined,
        fetchSettled: true,
        fetchFailed: false,
        initialId: 'conv-1',
      })
    ).toBeNull()
  })

  it('falls back to the server id when the client fetch fails', () => {
    expect(
      resolveListingConversationId({
        fetchedId: undefined,
        fetchSettled: true,
        fetchFailed: true,
        initialId: 'conv-1',
      })
    ).toBe('conv-1')
  })
})

describe('listingContactActionsPending', () => {
  it('shows a skeleton while auth or the conversation list is still unknown', () => {
    expect(
      listingContactActionsPending({
        conversationId: null,
        isSignedIn: false,
        authLoading: true,
        fetchSettled: false,
      })
    ).toBe(true)
    expect(
      listingContactActionsPending({
        conversationId: null,
        isSignedIn: true,
        authLoading: false,
        fetchSettled: false,
      })
    ).toBe(true)
  })

  it('does not flash send CTAs when a conversation id is already known', () => {
    expect(
      listingContactActionsPending({
        conversationId: 'conv-1',
        isSignedIn: false,
        authLoading: true,
        fetchSettled: false,
      })
    ).toBe(false)
  })

  it('shows send CTAs for a guest after auth has settled', () => {
    expect(
      listingContactActionsPending({
        conversationId: null,
        isSignedIn: false,
        authLoading: false,
        fetchSettled: false,
      })
    ).toBe(false)
  })

  it('does not skeleton again on a background refetch after an empty list', () => {
    expect(
      listingContactActionsPending({
        conversationId: null,
        isSignedIn: true,
        authLoading: false,
        fetchSettled: true,
      })
    ).toBe(false)
  })
})

describe('sortConversationsForInbox', () => {
  it('puts unread threads first, then newest activity', () => {
    const sorted = sortConversationsForInbox([
      { id: 'old-read', unread_count: 0, last_message_at: '2026-08-10T09:00:00.000Z' },
      { id: 'old-unread', unread_count: 1, last_message_at: '2026-08-01T09:00:00.000Z' },
      { id: 'new-read', unread_count: 0, last_message_at: '2026-08-19T09:00:00.000Z' },
      { id: 'new-unread', unread_count: 3, last_message_at: '2026-08-18T09:00:00.000Z' },
    ])

    expect(sorted.map((row) => row.id)).toEqual(['new-unread', 'old-unread', 'new-read', 'old-read'])
  })

  it('keeps conversations without a timestamp after dated ones in the same unread group', () => {
    const sorted = sortConversationsForInbox([
      { id: 'no-time', unread_count: 0, last_message_at: null },
      { id: 'dated', unread_count: 0, last_message_at: '2026-08-19T09:00:00.000Z' },
    ])

    expect(sorted.map((row) => row.id)).toEqual(['dated', 'no-time'])
  })
})

describe('formatConversationTime', () => {
  const now = new Date('2026-08-19T15:30:00')

  it('shows the clock time for messages from today', () => {
    expect(formatConversationTime('2026-08-19T08:05:00', now)).toBe('08:05')
  })

  it('shows day and month for earlier dates in the same year', () => {
    expect(formatConversationTime('2026-03-04T12:00:00', now)).toBe('04.03.')
  })

  it('includes the year for older messages', () => {
    expect(formatConversationTime('2025-12-31T12:00:00', now)).toBe('31.12.2025.')
  })
})

describe('formatMessageClock', () => {
  it('always shows hours and minutes', () => {
    expect(formatMessageClock('2026-08-19T08:05:00')).toBe('08:05')
  })
})

describe('formatMessageDayLabel', () => {
  const now = new Date('2026-08-19T15:30:00')

  it('labels today and yesterday', () => {
    expect(formatMessageDayLabel('2026-08-19T08:05:00', now)).toBe('Danas')
    expect(formatMessageDayLabel('2026-08-18T22:00:00', now)).toBe('Juče')
    expect(formatMessageDayLabel('2026-08-01T12:00:00', now)).toBe('01.08.2026.')
  })

  it('groups messages from the same local day', () => {
    expect(messageDayKey('2026-08-19T08:05:00')).toBe(messageDayKey('2026-08-19T23:50:00'))
    expect(messageDayKey('2026-08-19T08:05:00')).not.toBe(messageDayKey('2026-08-18T23:50:00'))
  })
})

describe('shouldSubmitComposerOnEnter', () => {
  it('sends on Enter and keeps a new line on Shift + Enter', () => {
    expect(shouldSubmitComposerOnEnter({ key: 'Enter', shiftKey: false })).toBe(true)
    expect(shouldSubmitComposerOnEnter({ key: 'Enter', shiftKey: true })).toBe(false)
    expect(shouldSubmitComposerOnEnter({ key: 'a', shiftKey: false })).toBe(false)
  })

  it('never sends on Enter from a touch keyboard', () => {
    expect(shouldSubmitComposerOnEnter({ key: 'Enter', shiftKey: false }, { touch: true })).toBe(false)
    expect(shouldSubmitComposerOnEnter({ key: 'Enter', shiftKey: false }, { touch: false })).toBe(true)
  })

  it('does not send while an IME composition is in progress', () => {
    expect(
      shouldSubmitComposerOnEnter({
        key: 'Enter',
        shiftKey: false,
        nativeEvent: { isComposing: true },
      })
    ).toBe(false)
  })
})

describe('canMutateTextMessage', () => {
  const userId = '11111111-1111-4111-8111-111111111111'
  const now = new Date('2026-08-24T12:00:00.000Z')

  function textMessage(
    overrides: Partial<{
      type: 'text' | 'booking_accepted'
      sender_id: string | null
      deleted_at: string | null
      created_at: string
    }> = {}
  ) {
    return {
      type: 'text' as const,
      sender_id: userId,
      deleted_at: null,
      created_at: '2026-08-24T11:50:00.000Z',
      ...overrides,
    }
  }

  it('allows the sender to change their own recent text', () => {
    expect(canMutateTextMessage({ message: textMessage(), userId, now })).toBe(true)
  })

  it('allows a change at the 15 minute mark', () => {
    expect(
      canMutateTextMessage({
        message: textMessage({ created_at: '2026-08-24T11:45:00.000Z' }),
        userId,
        now,
      })
    ).toBe(true)
  })

  it('blocks a change after 15 minutes', () => {
    expect(
      canMutateTextMessage({
        message: textMessage({ created_at: '2026-08-24T11:44:59.000Z' }),
        userId,
        now,
      })
    ).toBe(false)
  })

  it('blocks another person, system rows, and deleted text', () => {
    expect(
      canMutateTextMessage({
        message: textMessage({ sender_id: '22222222-2222-4222-8222-222222222222' }),
        userId,
        now,
      })
    ).toBe(false)
    expect(
      canMutateTextMessage({
        message: textMessage({ type: 'booking_accepted' }),
        userId,
        now,
      })
    ).toBe(false)
    expect(
      canMutateTextMessage({
        message: textMessage({ deleted_at: '2026-08-24T11:51:00.000Z' }),
        userId,
        now,
      })
    ).toBe(false)
    expect(canMutateTextMessage({ message: textMessage(), userId: null, now })).toBe(false)
  })

  it('still recognizes own text after the window closes', () => {
    expect(
      isOwnTextMessage({
        message: textMessage({ created_at: '2026-08-24T11:44:59.000Z' }),
        userId,
      })
    ).toBe(true)
    expect(
      isOwnTextMessage({
        message: textMessage({ sender_id: '22222222-2222-4222-8222-222222222222' }),
        userId,
      })
    ).toBe(false)
  })
})

describe('visibleMessageBody', () => {
  it('returns the placeholder for a deleted message', () => {
    expect(
      visibleMessageBody({ body: 'Tajna', deleted_at: '2026-08-24T12:00:00.000Z' })
    ).toBe(DELETED_MESSAGE_LABEL)
  })

  it('returns the live body otherwise', () => {
    expect(visibleMessageBody({ body: 'Zdravo', deleted_at: null })).toBe('Zdravo')
    expect(visibleMessageBody({ body: null, deleted_at: null })).toBe('')
  })
})

describe('optimistic message patches', () => {
  const message = {
    id: '11111111-1111-4111-8111-111111111111',
    conversation_id: '22222222-2222-4222-8222-222222222222',
    sender_id: '33333333-3333-4333-8333-333333333333',
    type: 'text' as const,
    body: 'Stari tekst',
    metadata: null,
    created_at: '2026-08-24T11:50:00.000Z',
    edited_at: null,
    deleted_at: null,
  }
  const now = new Date('2026-08-24T11:51:00.000Z')

  it('applies the new body and edited timestamp immediately', () => {
    expect(withEditedBody(message, '  Novi tekst  ', now)).toEqual({
      ...message,
      body: 'Novi tekst',
      edited_at: now.toISOString(),
    })
  })

  it('clears the body and stamps deleted_at', () => {
    expect(withDeletedMessage(message, now)).toEqual({
      ...message,
      body: null,
      deleted_at: now.toISOString(),
    })
  })
})

describe('shouldShowQuickReplies', () => {
  it('shows chips only to the owner who received the request', () => {
    expect(shouldShowQuickReplies('owner')).toBe(true)
    expect(shouldShowQuickReplies('renter')).toBe(false)
  })

  it('hides chips once the item has been handed over', () => {
    expect(shouldShowQuickReplies('owner', 'requested')).toBe(true)
    expect(shouldShowQuickReplies('owner', 'booked')).toBe(true)
    expect(shouldShowQuickReplies('owner', null)).toBe(true)
    for (const status of ['picked_up', 'returned', 'rated', 'cancelled', 'declined']) {
      expect(shouldShowQuickReplies('owner', status)).toBe(false)
    }
  })
})

describe('pendingDateProposal', () => {
  it('returns the proposal only while the request is open and both dates are set', async () => {
    const { pendingDateProposal } = await import('@/lib/messages/messages.helpers')
    const open = { status: 'requested', proposed_start_date: '2026-12-09', proposed_end_date: '2026-12-10' }
    expect(pendingDateProposal(open)).toEqual({ start: '2026-12-09', end: '2026-12-10' })
    expect(pendingDateProposal({ ...open, status: 'booked' })).toBeNull()
    expect(pendingDateProposal({ ...open, proposed_end_date: null })).toBeNull()
    expect(pendingDateProposal({ status: 'requested' })).toBeNull()
  })
})

describe('ticketStatusPill with a pending proposal', () => {
  it('tells each side whose turn it is', async () => {
    const { ticketStatusPill } = await import('@/lib/messages/messages.helpers')
    expect(ticketStatusPill('requested', 'renter', true)?.label).toBe('Predlog datuma')
    expect(ticketStatusPill('requested', 'owner', true)?.label).toBe('Čeka zakupca')
    expect(ticketStatusPill('requested', 'owner', false)?.label).toBe('Čeka potvrdu')
    expect(ticketStatusPill('requested', 'renter', false)?.label).toBe('Zahtev čeka odgovor')
    expect(ticketStatusPill('booked', 'renter', true)?.label).toBe('Rezervisano')
  })
})

describe('isNewProposal', () => {
  it('needs both dates and a term that differs from the request and the open proposal', async () => {
    const { isNewProposal } = await import('@/lib/messages/messages.helpers')
    const booking = {
      start_date: '2026-12-27',
      end_date: '2026-12-28',
      proposed_start_date: '2026-12-29',
      proposed_end_date: '2026-12-30',
    }
    expect(isNewProposal(null, '2026-12-28', booking)).toBe(false)
    expect(isNewProposal('2026-12-27', '2026-12-28', booking)).toBe(false)
    expect(isNewProposal('2026-12-29', '2026-12-30', booking)).toBe(false)
    expect(isNewProposal('2026-12-27', '2026-12-29', booking)).toBe(true)
  })
})

describe('ratedStatusPill', () => {
  it('says Ocenjeno only when both reviews are public', async () => {
    const { ratedStatusPill } = await import('@/lib/messages/messages.helpers')
    expect(ratedStatusPill({ id: 'b', status: 'returned' })).toBeNull()
    expect(ratedStatusPill({ id: 'b', status: 'rated', reviews_published: true })?.label).toBe('Ocenjeno')
    expect(ratedStatusPill({ id: 'b', status: 'rated', viewer_has_reviewed: true })?.label).toBe('Čeka drugu ocenu')
    expect(ratedStatusPill({ id: 'b', status: 'rated', viewer_has_reviewed: false })?.label).toBe('Čeka tvoju ocenu')
  })
})

describe('reviewSystemMessageText', () => {
  const rated = (published: boolean, bookingId = 'b') => ({
    type: 'booking_rated',
    body: published ? 'Obe ocene su objavljene.' : 'Ocena je ostavljena.',
    metadata: { booking_id: bookingId, published },
  })

  it('tells the reader whose review it was', async () => {
    const { reviewSystemMessageText } = await import('@/lib/messages/messages.helpers')
    const booking = { id: 'b', status: 'rated' }
    expect(reviewSystemMessageText(rated(false), { ...booking, viewer_has_reviewed: true })).toMatch(/^Tvoja ocena/)
    expect(reviewSystemMessageText(rated(false), { ...booking, viewer_has_reviewed: false })).toMatch(/^Druga strana/)
    expect(reviewSystemMessageText(rated(false), { ...booking, reviews_published: true })).toBe('Prva ocena je ostavljena.')
  })

  it('leaves other messages, published notes and older rentals alone', async () => {
    const { reviewSystemMessageText } = await import('@/lib/messages/messages.helpers')
    const booking = { id: 'b', status: 'rated', viewer_has_reviewed: true }
    expect(reviewSystemMessageText(rated(true), booking)).toBe('Obe ocene su objavljene.')
    expect(reviewSystemMessageText(rated(false, 'older'), booking)).toBe('Ocena je ostavljena.')
    expect(reviewSystemMessageText({ type: 'system', body: 'x', metadata: null }, booking)).toBe('x')
    expect(reviewSystemMessageText(rated(false), null)).toBe('Ocena je ostavljena.')
  })
})
