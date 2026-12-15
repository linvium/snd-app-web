import { formatDateRange } from '@/lib/search/search.helpers'
import type { ConversationRole, Message, MessagePresentation, MessageType } from '@/types/message'

export function isBookingRequestType(type: MessageType | string): boolean {
  return type === 'system_booking_requested' || type === 'booking_request'
}

export const MESSAGE_MUTATION_WINDOW_MS = 15 * 60 * 1000

export const DELETED_MESSAGE_LABEL = 'Poruka je obrisana'

export const MESSAGE_MUTATION_WINDOW_EXPIRED =
  'Poruku možeš izmeniti ili obrisati samo u prvih 15 minuta.'

export function isOwnTextMessage(input: {
  message: Pick<Message, 'type' | 'sender_id' | 'deleted_at'>
  userId: string | null | undefined
}): boolean {
  const { message, userId } = input
  if (!userId) return false
  if (message.type !== 'text') return false
  if (message.sender_id !== userId) return false
  if (message.deleted_at) return false
  return true
}

export function canMutateTextMessage(input: {
  message: Pick<Message, 'type' | 'sender_id' | 'deleted_at' | 'created_at'>
  userId: string | null | undefined
  now?: Date
}): boolean {
  const { message, userId, now = new Date() } = input
  if (!isOwnTextMessage({ message, userId })) return false
  const created = Date.parse(message.created_at)
  if (Number.isNaN(created)) return false
  return now.getTime() - created <= MESSAGE_MUTATION_WINDOW_MS
}

export function visibleMessageBody(message: Pick<Message, 'body' | 'deleted_at'>): string {
  if (message.deleted_at) return DELETED_MESSAGE_LABEL
  return message.body ?? ''
}

export function withEditedBody(message: Message, body: string, now = new Date()): Message {
  return {
    ...message,
    body: body.trim(),
    edited_at: now.toISOString(),
  }
}

export function withDeletedMessage(message: Message, now = new Date()): Message {
  return {
    ...message,
    body: null,
    deleted_at: now.toISOString(),
  }
}

export function messagePresentation(
  message: Pick<Message, 'type' | 'sender_id'>
): MessagePresentation {
  if (isBookingRequestType(message.type)) return 'request_card'
  if (message.sender_id) return 'text_bubble'
  if (message.type === 'text') return 'text_bubble'
  return 'system'
}

export function requestCardDatesLabel(startDate: string | null, endDate: string | null): string {
  if (!startDate || !endDate) return 'Datumi nisu izabrani.'
  return formatDateRange(startDate, endDate) ?? 'Datumi nisu izabrani.'
}

type PartyNameFields = {
  display_name: string | null
  first_name: string | null
  last_name: string | null
}

function nonempty(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

export function conversationPartyLabel(
  profile: PartyNameFields | null,
  email: string | null
): string {
  const displayName = nonempty(profile?.display_name)
  if (displayName) return displayName

  const firstName = nonempty(profile?.first_name)
  const lastName = nonempty(profile?.last_name)
  if (firstName && lastName) return `${firstName} ${lastName.charAt(0)}.`
  if (firstName) return firstName

  return nonempty(email) ?? 'Korisnik'
}

export function unreadMessageTotal(unreadCounts: number[]): number {
  return unreadCounts.reduce((sum, count) => sum + count, 0)
}

export function conversationsForListing<T extends { listing: { id: string } }>(
  conversations: T[],
  listingId: string
): T[] {
  return conversations.filter((conversation) => conversation.listing.id === listingId)
}

export function resolveListingConversationId(input: {
  fetchedId: string | undefined
  fetchSettled: boolean
  fetchFailed: boolean
  initialId: string | null
}): string | null {
  if (input.fetchFailed) return input.initialId
  if (input.fetchSettled) return input.fetchedId ?? null
  return input.initialId
}

export function listingContactActionsPending(input: {
  conversationId: string | null
  isSignedIn: boolean
  authLoading: boolean
  fetchSettled: boolean
}): boolean {
  if (input.conversationId) return false
  if (input.authLoading) return true
  return input.isSignedIn && !input.fetchSettled
}

function lastMessageTime(iso: string | null): number {
  if (!iso) return 0
  const value = Date.parse(iso)
  return Number.isNaN(value) ? 0 : value
}

export function sortConversationsForInbox<
  T extends { unread_count: number; last_message_at: string | null },
>(conversations: T[]): T[] {
  return [...conversations].sort((left, right) => {
    const unreadDelta = Number(right.unread_count > 0) - Number(left.unread_count > 0)
    if (unreadDelta !== 0) return unreadDelta
    return lastMessageTime(right.last_message_at) - lastMessageTime(left.last_message_at)
  })
}

export function formatConversationTime(iso: string | null, now = new Date()): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const pad = (value: number) => String(value).padStart(2, '0')
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (sameDay) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`
  }

  if (date.getFullYear() === now.getFullYear()) {
    return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`
  }

  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}.`
}

export function formatMessageClock(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function messageDayKey(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function formatMessageDayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const diffDays = Math.round((startOfLocalDay(now) - startOfLocalDay(date)) / 86_400_000)
  if (diffDays === 0) return 'Danas'
  if (diffDays === 1) return 'Juče'

  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}.`
}

export function shouldSubmitComposerOnEnter(
  event: {
    key: string
    shiftKey: boolean
    nativeEvent?: { isComposing?: boolean }
  },
  options: { touch?: boolean } = {}
): boolean {
  if (event.nativeEvent?.isComposing) return false
  // A phone keyboard has no Shift + Enter: Enter has to stay a new line there,
  // and the send button sends.
  if (options.touch) return false
  return event.key === 'Enter' && !event.shiftKey
}

/** Coarse pointer = touch screen without a mouse; the composer follows phone conventions. */
export function isTouchComposer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(pointer: coarse)').matches
}

export type ConversationTab = 'all' | 'unread' | 'requests'

export const CONVERSATION_TABS: readonly { key: ConversationTab; label: string }[] = [
  { key: 'all', label: 'Sve' },
  { key: 'unread', label: 'Nepročitano' },
  { key: 'requests', label: 'Zahtevi' },
] as const

export type BookingPillTone = 'wait' | 'ok' | 'done' | 'late'

export interface BookingPill {
  label: string
  tone: BookingPillTone
}

/**
 * The reservation state, shown on the row itself so the inbox says what is
 * burning without opening every conversation.
 */
export function bookingStatusPill(status: string | null | undefined): BookingPill | null {
  switch (status) {
    case 'requested':
      return { label: 'Zahtev čeka odgovor', tone: 'wait' }
    case 'booked':
      return { label: 'Rezervisano', tone: 'ok' }
    case 'picked_up':
      return { label: 'Preuzeto', tone: 'ok' }
    case 'returned':
      return { label: 'Vraćeno', tone: 'done' }
    case 'rated':
      return { label: 'Ocenjeno', tone: 'done' }
    case 'declined':
      return { label: 'Odbijeno', tone: 'done' }
    case 'expired':
      return { label: 'Isteklo', tone: 'late' }
    case 'cancelled_by_renter':
    case 'cancelled_by_owner':
      return { label: 'Otkazano', tone: 'late' }
    default:
      return null
  }
}

/**
 * Status on the request card inside the thread. Inbox rows keep
 * bookingStatusPill.
 *
 * A request that is still open reads differently depending on who is waiting:
 * the owner is the one who has to answer, so their label names that move.
 */
export function ticketStatusPill(
  status: string | null | undefined,
  role: ConversationRole,
  hasProposal = false
): BookingPill | null {
  if (status === 'requested' && hasProposal) {
    return role === 'renter'
      ? { label: 'Predlog datuma', tone: 'wait' }
      : { label: 'Čeka zakupca', tone: 'wait' }
  }
  if (status === 'requested' && role === 'owner') {
    return { label: 'Čeka potvrdu', tone: 'wait' }
  }
  return bookingStatusPill(status)
}

/**
 * Bookings still waiting on somebody - used for the "Zahtevi" tab.
 *
 * Only an unanswered request: once the owner accepts, the term is booked and
 * nothing is left to settle through the platform.
 */
export function isOpenRequestStatus(status: string | null | undefined): boolean {
  return status === 'requested'
}

/**
 * A booking that still ties renter and item together: waiting for an answer,
 * agreed, or the item is out. Anything else (returned, rated, declined,
 * expired, cancelled) is finished, so the renter may ask for new dates - the
 * request RPC reuses the same conversation for it.
 */
export function isActiveBookingStatus(status: string | null | undefined): boolean {
  return status === 'requested' || status === 'booked' || status === 'picked_up'
}

type FilterableConversation = {
  unread_count: number
  booking: { status: string } | null
  listing: { title: string }
  other_party: { display_name: string }
  last_message_preview: string | null
}

export function conversationMatchesQuery<T extends FilterableConversation>(
  conversation: T,
  query: string
): boolean {
  const term = query.trim().toLowerCase()
  if (!term) return true
  return [
    conversation.listing.title,
    conversation.other_party.display_name,
    conversation.last_message_preview ?? '',
  ].some((field) => field.toLowerCase().includes(term))
}

export function filterConversations<T extends FilterableConversation>(
  conversations: T[],
  tab: ConversationTab,
  query = ''
): T[] {
  return conversations.filter((conversation) => {
    if (!conversationMatchesQuery(conversation, query)) return false
    if (tab === 'unread') return conversation.unread_count > 0
    if (tab === 'requests') return isOpenRequestStatus(conversation.booking?.status)
    return true
  })
}

export function conversationTabCounts<T extends FilterableConversation>(
  conversations: T[]
): Record<ConversationTab, number> {
  return {
    all: conversations.length,
    unread: conversations.filter((conversation) => conversation.unread_count > 0).length,
    requests: conversations.filter((conversation) => isOpenRequestStatus(conversation.booking?.status))
      .length,
  }
}

/** Reply templates the composer can drop in — plain text, nothing pre-sent. */
export const QUICK_REPLIES: readonly string[] = [
  'Da, dostupno je.',
  'Kada ti odgovara preuzimanje?',
  'Nažalost, zauzeto je u tom terminu.',
  'Javi se kad krećeš, pa da se nađemo.',
] as const

/** Owner received the request; the renter who sent it does not need these chips. */
export function shouldShowQuickReplies(role: ConversationRole, bookingStatus?: string | null): boolean {
  if (role !== 'owner') return false
  // The chips are about availability and arranging pickup; after the
  // handover they no longer fit the conversation.
  return !bookingStatus || bookingStatus === 'requested' || bookingStatus === 'booked'
}

/**
 * Renting the same item again reuses the thread, so a conversation can hold
 * several request cards. Only the newest one is the live ticket; older ones
 * must not repeat the current dates and accept/decline buttons.
 */
export function latestRequestMessageId<T extends { id: string; type: MessageType | string }>(
  messages: T[]
): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (isBookingRequestType(messages[index].type)) return messages[index].id
  }
  return null
}

/** One line for an earlier request in the same thread: "Raniji zahtev za 9–11. dec". */
export function pastRequestLabel(metadata: Record<string, unknown> | null | undefined): string {
  const from = typeof metadata?.start_date === 'string' ? metadata.start_date : null
  const to = typeof metadata?.end_date === 'string' ? metadata.end_date : null
  const range = formatDateRange(from, to)
  return range ? `Raniji zahtev za ${range}` : 'Raniji zahtev'
}

/**
 * Listing page: may the renter send a new request although a thread exists?
 * Only once the thread is known to be loaded and its booking is finished.
 */
export function canRequestListingAgain(input: {
  conversationId: string | null
  fetchSucceeded: boolean
  bookingStatus: string | null | undefined
}): boolean {
  return (
    Boolean(input.conversationId) &&
    input.fetchSucceeded &&
    !isActiveBookingStatus(input.bookingStatus)
  )
}

/** Note shown in the thread banner after the viewer has left their review. */
export function reviewSubmittedNote(reviewsPublished: boolean | undefined): string {
  return reviewsPublished
    ? 'Obe ocene su objavljene. Hvala!'
    : 'Ocena je poslata. Objavljuje se kada i druga strana oceni.'
}

/** The owner's counter-proposal on an open request, if the renter has not answered yet. */
export function pendingDateProposal(booking: {
  status: string
  proposed_start_date?: string | null
  proposed_end_date?: string | null
}): { start: string; end: string } | null {
  if (booking.status !== 'requested') return null
  if (!booking.proposed_start_date || !booking.proposed_end_date) return null
  return { start: booking.proposed_start_date, end: booking.proposed_end_date }
}

/**
 * "Pošalji predlog" needs two dates that differ from what the renter asked
 * for (and from a proposal already on the table) - proposing the same term
 * back only adds a step.
 */
export function isNewProposal(
  from: string | null,
  to: string | null,
  booking: {
    start_date: string | null
    end_date: string | null
    proposed_start_date?: string | null
    proposed_end_date?: string | null
  }
): boolean {
  if (!from || !to) return false
  if (from === booking.start_date && to === booking.end_date) return false
  if (from === booking.proposed_start_date && to === booking.proposed_end_date) return false
  return true
}

type ReviewStateBooking = {
  id: string
  status: string
  viewer_has_reviewed?: boolean
  reviews_published?: boolean
}

/**
 * The booking moves to "rated" with the first review, so "Ocenjeno" showed up
 * while one side still had to rate. Label it by what is actually left.
 */
export function ratedStatusPill(booking: ReviewStateBooking): BookingPill | null {
  if (booking.status !== 'rated') return null
  if (booking.reviews_published) return { label: 'Ocenjeno', tone: 'done' }
  if (booking.viewer_has_reviewed) return { label: 'Čeka drugu ocenu', tone: 'wait' }
  return { label: 'Čeka tvoju ocenu', tone: 'wait' }
}

/**
 * The database writes "Ocena je ostavljena." without saying whose; the reader
 * knows whether it was theirs. Only rewritten for the booking the thread is
 * about - an older rental in the same thread keeps the stored text.
 */
export function reviewSystemMessageText(
  message: { type: string; body: string | null; metadata: Record<string, unknown> | null },
  booking: ReviewStateBooking | null
): string | null {
  if (message.type !== 'booking_rated') return message.body
  if (message.metadata?.published === true) return message.body
  if (!booking || message.metadata?.booking_id !== booking.id) return message.body
  if (booking.reviews_published) return 'Prva ocena je ostavljena.'
  if (booking.viewer_has_reviewed) {
    return 'Tvoja ocena je sačuvana. Objavljuje se kada i druga strana oceni.'
  }
  return 'Druga strana je ocenila. Ostavi i ti ocenu.'
}
