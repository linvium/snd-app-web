'use client'

import { useState } from 'react'
import { CalendarClockIcon, PackageCheckIcon, StarIcon, UndoDotIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useRespondToBookingRequest } from '@/hooks/bookings'
import { handoverAvailableFrom, isTooEarlyForHandover, localTodayIso } from '@/lib/bookings'
import { formatTicketDate } from '@/lib/messages/booking-steps'
import { pendingDateProposal, reviewSubmittedNote } from '@/lib/messages/messages.helpers'
import { ApiError } from '@/lib/search'
import type { ConversationBookingSummary, ConversationRole } from '@/types'

/**
 * What this person can do about the reservation right now.
 *
 * One bar above the composer, showing exactly one move - the reservation is a
 * queue of turns, and a screen offering "pick up", "return" and "rate" at once
 * would be inviting the owner to skip steps that mean something.
 */
export function BookingStageActions({
  booking,
  role,
  onReview,
}: {
  booking: ConversationBookingSummary
  role: ConversationRole
  onReview: () => void
}) {
  const respond = useRespondToBookingRequest()
  const [error, setError] = useState<string | null>(null)

  const move = (
    action: 'mark_picked_up' | 'mark_returned' | 'accept_proposal' | 'decline_proposal'
  ) => {
    setError(null)
    respond.mutate(
      { bookingId: booking.id, action },
      {
        onError: (moveError) => {
          setError(
            moveError instanceof ApiError
              ? moveError.message
              : 'Nije sačuvano. Pokušaj ponovo.'
          )
        },
      }
    )
  }

  const status = booking.status
  // Handover can be marked from the day before the term starts (an evening
  // pickup), not earlier - a booking for next week was walked all the way to
  // "rated" before its first day. The database enforces the same rule.
  const pickupFrom = handoverAvailableFrom(booking.start_date)
  const tooEarlyForPickup = isTooEarlyForHandover(booking.start_date, localTodayIso())

  let content: React.ReactNode = null
  const proposal = pendingDateProposal(booking)
  const proposalLabel = proposal
    ? `${formatTicketDate(proposal.start)} → ${formatTicketDate(proposal.end)}`
    : null

  if (proposal && role === 'renter') {
    content = (
      <>
        <Note icon={<CalendarClockIcon className="size-4" aria-hidden />}>
          Vlasnik predlaže druge datume: <strong className="font-semibold">{proposalLabel}</strong>
        </Note>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            data-testid="proposal-decline"
            disabled={respond.isPending}
            loading={respond.isPending && respond.variables?.action === 'decline_proposal'}
            onClick={() => move('decline_proposal')}
          >
            Odbij predlog
          </Button>
          <Button
            size="sm"
            data-testid="proposal-accept"
            disabled={respond.isPending}
            loading={respond.isPending && respond.variables?.action === 'accept_proposal'}
            onClick={() => move('accept_proposal')}
            className="bg-brand-500 hover:bg-brand-600"
          >
            Prihvati predlog
          </Button>
        </div>
      </>
    )
  } else if (proposal && role === 'owner') {
    content = (
      <Note icon={<CalendarClockIcon className="size-4" aria-hidden />}>
        Predložio si {proposalLabel}. Čeka se odgovor zakupca.
      </Note>
    )
  } else if (status === 'booked' && role === 'owner') {
    content = (
      <>
        <Note icon={<PackageCheckIcon className="size-4" aria-hidden />}>
          {tooEarlyForPickup && pickupFrom
            ? `Rezervisano. Preuzimanje možeš označiti od ${formatTicketDate(pickupFrom)}.`
            : 'Rezervisano. Označi preuzimanje kada predaš predmet.'}
        </Note>
        <Button
          size="sm"
          data-testid="stage-picked-up"
          disabled={respond.isPending || tooEarlyForPickup}
          onClick={() => move('mark_picked_up')}
          className="bg-brand-500 hover:bg-brand-600"
        >
          Označi kao preuzeto
        </Button>
      </>
    )
  } else if (status === 'booked' && role === 'renter') {
    content = (
      <Note icon={<PackageCheckIcon className="size-4" aria-hidden />}>
        Rezervisano. Dogovorite preuzimanje
        {booking.start_date ? ` (${formatTicketDate(booking.start_date)})` : ''} i plaćanje direktno
        sa vlasnikom.
      </Note>
    )
  } else if (status === 'picked_up' && role === 'owner') {
    content = (
      <>
        <Note icon={<UndoDotIcon className="size-4" aria-hidden />}>
          Predmet je kod zakupca
          {booking.end_date ? ` do ${formatTicketDate(booking.end_date)}` : ''}.
        </Note>
        <Button
          size="sm"
          data-testid="stage-returned"
          disabled={respond.isPending}
          onClick={() => move('mark_returned')}
          className="bg-brand-500 hover:bg-brand-600"
        >
          Označi kao vraćeno
        </Button>
      </>
    )
  } else if (status === 'picked_up' && role === 'renter') {
    content = (
      <Note icon={<UndoDotIcon className="size-4" aria-hidden />}>
        Preuzeto. Vraćanje
        {booking.end_date ? `: ${formatTicketDate(booking.end_date)}` : ' po dogovoru'}.
      </Note>
    )
  } else if ((status === 'returned' || status === 'rated') && !booking.viewer_has_reviewed) {
    content = (
      <>
        <Note icon={<StarIcon className="size-4" aria-hidden />}>
          Iznajmljivanje je završeno. Ostavi ocenu.
        </Note>
        <Button
          size="sm"
          data-testid="stage-review"
          onClick={onReview}
          className="bg-brand-500 hover:bg-brand-600"
        >
          Ostavi ocenu
        </Button>
      </>
    )
  } else if (status === 'rated' || status === 'returned') {
    content = (
      <Note icon={<StarIcon className="size-4" aria-hidden />}>
        {reviewSubmittedNote(booking.reviews_published)}
      </Note>
    )
  }

  if (!content) return null

  return (
    <div
      data-testid="booking-stage-actions"
      className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-muted/50 px-3 py-2.5"
    >
      {content}
      {error ? (
        <p className="m-0 w-full text-[12.5px] text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function Note({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="m-0 flex min-w-0 flex-1 items-center gap-2 text-[13px] text-foreground">
      <span className="shrink-0 text-muted-foreground">{icon}</span>
      <span className="min-w-0">{children}</span>
    </p>
  )
}
