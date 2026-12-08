'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRightIcon, ClockIcon, HandshakeIcon, XIcon } from 'lucide-react'

import DateRangePicker from '@/components/search/DateRangePicker'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useRespondToBookingRequest } from '@/hooks/bookings'
import { useMediaQuery } from '@/hooks/search'
import { formatTicketDate } from '@/lib/messages/booking-steps'
import { isNewProposal, pendingDateProposal } from '@/lib/messages/messages.helpers'
import {
  bookingDurationLabel,
  DECLINE_REASON_MAX,
  ownerReviewMoney,
  pendingRequestBannerDetail,
  ticketPriceBreakdownLabel,
} from '@/lib/messages/request-review.helpers'
import { ApiError } from '@/lib/search'
import { formatPriceMinor } from '@/lib/search/search.helpers'
import type { ConversationBookingSummary, ConversationListing } from '@/types/message'

export type RequestReviewMode = 'review' | 'propose' | 'decline'

export function PendingRequestBanner({
  booking,
  onReview,
}: {
  booking: ConversationBookingSummary
  onReview: () => void
}) {
  const detail = pendingRequestBannerDetail(booking)

  return (
    <button
      type="button"
      onClick={onReview}
      data-testid="pending-request-banner"
      className="flex w-full shrink-0 cursor-pointer items-center gap-2.5 border-0 border-b border-warning/40 bg-warning-soft px-3 py-2.5 text-left"
    >
      <ClockIcon className="size-4 shrink-0 text-amber-700" strokeWidth={2} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-amber-900">
          Zahtev čeka tvoju potvrdu
        </span>
        {detail ? <span className="block text-[11.5px] text-amber-800">{detail}</span> : null}
      </span>
      <span className="shrink-0 rounded-lg bg-warning px-3 py-2 text-[12.5px] font-bold text-amber-950">
        Pregledaj
      </span>
    </button>
  )
}

function RequestReviewActions({
  busy,
  acceptPending,
  proposePending,
  declinePending,
  error,
  mode,
  canSubmitPropose,
  canAccept,
  hasProposal = false,
  onAccept,
  onDecline,
  onOpenPropose,
  onSubmitPropose,
  onConfirmDecline,
  onBack,
}: {
  busy: boolean
  acceptPending: boolean
  proposePending: boolean
  declinePending: boolean
  error: string | null
  mode: RequestReviewMode
  canSubmitPropose: boolean
  canAccept: boolean
  hasProposal?: boolean
  onAccept: () => void
  onDecline: () => void
  onOpenPropose: () => void
  onSubmitPropose: () => void
  onConfirmDecline: () => void
  onBack: () => void
}) {
  return (
    <div className="grid shrink-0 gap-2 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {error ? (
        <p className="m-0 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {mode === 'review' ? (
        <>
          <Button
            data-testid="request-accept"
            disabled={busy || !canAccept}
            loading={acceptPending}
            onClick={onAccept}
            className="h-11 bg-brand-500 hover:bg-brand-600"
          >
            Prihvati zahtev
          </Button>
          {!canAccept ? (
            <p className="m-0 text-[12.5px] text-muted-foreground">
              {hasProposal
                ? 'Zakupac još odgovara na tvoj predlog datuma.'
                : 'Prihvatanjem se rezerviše termin, pa prvo predloži datume.'}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              data-testid="request-propose-dates"
              disabled={busy}
              className="h-11 whitespace-normal text-[13px] leading-tight"
              onClick={onOpenPropose}
            >
              Predloži druge datume
            </Button>
            <Button
              variant="secondary"
              data-testid="request-decline"
              disabled={busy}
              className="h-11"
              onClick={onDecline}
            >
              Odbij
            </Button>
          </div>
        </>
      ) : mode === 'decline' ? (
        <>
          <Button
            data-testid="request-decline-confirm"
            variant="destructive"
            disabled={busy}
            loading={declinePending}
            onClick={onConfirmDecline}
            className="h-11"
          >
            Odbij zahtev
          </Button>
          <Button variant="secondary" className="h-11" disabled={busy} onClick={onBack}>
            Nazad
          </Button>
        </>
      ) : (
        <>
          <Button
            data-testid="request-propose-submit"
            disabled={busy || !canSubmitPropose}
            loading={proposePending}
            onClick={onSubmitPropose}
            className="h-11 bg-brand-500 hover:bg-brand-600"
          >
            Pošalji predlog
          </Button>
          <Button variant="secondary" className="h-11" disabled={busy} onClick={onBack}>
            Nazad
          </Button>
        </>
      )}
    </div>
  )
}

function RequestReviewPanel({
  booking,
  listing,
  mode,
  from,
  to,
  isDesktop,
  showGrabber,
  showClose,
  onClose,
  onDatesChange,
  reason,
  onReasonChange,
  actions,
}: {
  booking: ConversationBookingSummary
  listing: ConversationListing
  mode: RequestReviewMode
  from: string | null
  to: string | null
  isDesktop: boolean
  showGrabber: boolean
  showClose: boolean
  onClose: () => void
  onDatesChange: (from: string | null, to: string | null) => void
  reason: string
  onReasonChange: (reason: string) => void
  actions: ReactNode
}) {
  const fromLabel = formatTicketDate(booking.start_date)
  const toLabel = formatTicketDate(booking.end_date)
  const duration = bookingDurationLabel(booking.days_count)
  const money = ownerReviewMoney(booking, listing)

  return (
    <>
      {showGrabber ? (
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-border" aria-hidden />
      ) : null}

      <header className="relative shrink-0 border-b border-border px-4 pt-3 pr-12 pb-3">
        <p className="m-0 text-[11px] font-semibold tracking-[0.09em] text-muted-foreground uppercase">
          Zahtev za iznajmljivanje
        </p>
        <div className="mt-1 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-[17px] font-semibold tracking-[-0.02em] text-card-foreground">
              {listing.title}
            </h2>
          </div>
          <span className="mt-0.5 shrink-0 rounded-full bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
            Čeka potvrdu
          </span>
        </div>
        {showClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori"
            className="absolute top-3 right-3 grid size-8 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <XIcon className="size-4" />
          </button>
        ) : null}
      </header>

      <div className="snd-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5">
        {mode === 'review' ? (
          <>
            {fromLabel && toLabel ? (
              <div className="mb-3.5 flex items-center gap-2.5 rounded-xl bg-muted/70 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-semibold tracking-[-0.01em] text-card-foreground">
                    {fromLabel}
                  </p>
                  <p className="mt-0.5 mb-0 text-xs text-muted-foreground">preuzimanje</p>
                </div>
                <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-semibold tracking-[-0.01em] text-card-foreground">
                    {toLabel}
                  </p>
                  <p className="mt-0.5 mb-0 text-xs text-muted-foreground">vraćanje</p>
                </div>
              </div>
            ) : (
              <p className="mb-3.5 rounded-xl bg-muted/70 px-3.5 py-3 text-[13px] text-muted-foreground">
                Datumi nisu izabrani. Dogovorite ih u razgovoru.
              </p>
            )}

            {duration ? (
              <p className="mt-0 mb-3 text-[13px] text-muted-foreground">{duration}</p>
            ) : null}

            {money ? (
              <dl className="m-0 grid gap-1.5 text-sm text-card-foreground">
                {money.dailyMinor && money.days ? (
                  <div className="flex justify-between gap-3">
                    <dt className="m-0 text-muted-foreground">
                      {ticketPriceBreakdownLabel(
                        money.dailyMinor,
                        money.days,
                        money.rentalMinor,
                        formatPriceMinor,
                        bookingDurationLabel
                      )}
                    </dt>
                    <dd className="m-0">{formatPriceMinor(money.rentalMinor)}</dd>
                  </div>
                ) : null}
                <div className="mt-1 flex justify-between gap-3 border-t border-border pt-2.5 text-base font-bold">
                  <dt>Cena najma</dt>
                  <dd className="m-0">{formatPriceMinor(money.rentalMinor)}</dd>
                </div>
              </dl>
            ) : null}

            <div className="mt-4 rounded-xl bg-muted p-3 text-[12.5px] leading-relaxed text-muted-foreground">
              <p className="m-0 mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-card-foreground">
                <HandshakeIcon className="size-4 shrink-0" aria-hidden />
                Plaćanje dogovarate direktno
              </p>
              <p className="m-0">
                Prihvatanjem je termin rezervisan. SND ne naplaćuje iznajmljivanje - cenu najma
                zakupac plaća tebi, kako se dogovorite. Slikajte predmet pri predaji i pri vraćanju.
              </p>
            </div>
          </>
        ) : mode === 'decline' ? (
          <div className="grid gap-2" data-testid="request-decline-panel">
            <p className="m-0 text-[15px] font-semibold text-card-foreground">Odbiti zahtev?</p>
            <p className="m-0 text-[13px] text-muted-foreground">
              {fromLabel && toLabel
                ? `Termin ${fromLabel} → ${toLabel} ostaje slobodan za druge. `
                : ''}
              Zakupac će videti da je zahtev odbijen. Ovo se ne može poništiti.
            </p>
            <label htmlFor="decline-reason" className="mt-2 text-[13px] font-medium text-card-foreground">
              Poruka zakupcu <span className="font-normal text-muted-foreground">(nije obavezno)</span>
            </label>
            <Textarea
              id="decline-reason"
              data-testid="request-decline-reason"
              value={reason}
              maxLength={DECLINE_REASON_MAX}
              onChange={(event) => onReasonChange(event.target.value)}
              placeholder="npr. Taj vikend je predmet već zauzet, javi se za sledeći."
              rows={3}
            />
            <p className="m-0 text-right text-[11.5px] text-muted-foreground">
              {reason.length}/{DECLINE_REASON_MAX}
            </p>
          </div>
        ) : (
          <DateRangePicker
            layout={isDesktop ? 'split' : 'stack'}
            from={from}
            to={to}
            onChange={onDatesChange}
          />
        )}
      </div>

      {actions}
    </>
  )
}

export function RequestReviewDialog({
  open,
  onOpenChange,
  booking,
  listing,
  initialMode = 'review',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  booking: ConversationBookingSummary
  listing: ConversationListing
  initialMode?: RequestReviewMode
}) {
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const respond = useRespondToBookingRequest()
  const [mode, setMode] = useState<RequestReviewMode>(initialMode)
  const [from, setFrom] = useState<string | null>(booking.start_date)
  const [to, setTo] = useState<string | null>(booking.end_date)
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (!open) return
    setMode(initialMode)
    setReason('')
    setFrom(booking.start_date)
    setTo(booking.end_date)
    setError(null)
  }, [open, initialMode, booking.start_date, booking.end_date])

  const busy = respond.isPending

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setMode('review')
      setError(null)
      setReason('')
      setFrom(booking.start_date)
      setTo(booking.end_date)
    }
    onOpenChange(next)
  }

  const handleRespond = (action: 'accept' | 'decline' | 'propose') => {
    if (action === 'propose' && (!from || !to)) {
      setError('Izaberi oba datuma.')
      return
    }
    setError(null)
    respond.mutate(
      {
        bookingId: booking.id,
        action,
        startDate: action === 'propose' ? from : null,
        endDate: action === 'propose' ? to : null,
        reason: action === 'decline' ? reason.trim() || null : null,
      },
      {
        onSuccess: () => handleOpenChange(false),
        onError: (respondError) => {
          setError(
            respondError instanceof ApiError
              ? respondError.message
              : 'Odgovor nije sačuvan. Pokušaj ponovo.'
          )
        },
      }
    )
  }

  const actions = (
    <RequestReviewActions
      busy={busy}
      acceptPending={respond.isPending && respond.variables?.action === 'accept'}
      proposePending={respond.isPending && respond.variables?.action === 'propose'}
      declinePending={respond.isPending && respond.variables?.action === 'decline'}
      error={error}
      mode={mode}
      canSubmitPropose={isNewProposal(from, to, booking)}
      canAccept={Boolean(booking.start_date && booking.end_date) && !pendingDateProposal(booking)}
      hasProposal={Boolean(pendingDateProposal(booking))}
      onAccept={() => handleRespond('accept')}
      onDecline={() => {
        setError(null)
        setMode('decline')
      }}
      onOpenPropose={() => {
        setError(null)
        setMode('propose')
      }}
      onSubmitPropose={() => handleRespond('propose')}
      onConfirmDecline={() => handleRespond('decline')}
      onBack={() => setMode('review')}
    />
  )

  const panel = (
    <RequestReviewPanel
      booking={booking}
      listing={listing}
      mode={mode}
      from={from}
      to={to}
      isDesktop={isDesktop}
      showGrabber={!isDesktop}
      showClose={!isDesktop}
      onClose={() => handleOpenChange(false)}
      onDatesChange={(nextFrom, nextTo) => {
        setFrom(nextFrom)
        setTo(nextTo)
      }}
      reason={reason}
      onReasonChange={setReason}
      actions={actions}
    />
  )

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          data-testid="request-review-dialog"
          className="flex max-h-[82dvh] flex-col overflow-hidden p-0 sm:max-w-md"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>Zahtev za iznajmljivanje</DialogTitle>
            <DialogDescription>Pregled zahteva i odgovor vlasnika.</DialogDescription>
          </DialogHeader>
          {panel}
        </DialogContent>
      </Dialog>
    )
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-review-title"
      data-testid="request-review-dialog"
    >
      <button
        type="button"
        aria-label="Zatvori pregled"
        onClick={() => handleOpenChange(false)}
        className="absolute inset-0 cursor-pointer border-0 bg-black/40"
      />
      <div className="relative flex max-h-[min(82dvh,calc(100dvh-env(safe-area-inset-bottom)))] min-h-0 w-full flex-col overflow-hidden rounded-t-3xl bg-card shadow-lg">
        <span id="request-review-title" className="sr-only">
          Zahtev za iznajmljivanje
        </span>
        {panel}
      </div>
    </div>
  )
}
