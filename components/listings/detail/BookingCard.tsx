'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { AlertCircleIcon, CalendarIcon, InfoIcon, StarIcon } from 'lucide-react'

import PriceTiers from '@/components/listings/detail/PriceTable'
import DateRangePicker from '@/components/search/DateRangePicker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuthSession } from '@/context/AuthContext'
import { useListingQuoteView } from '@/hooks/listings'
import { useMediaQuery } from '@/hooks/search'
import { isRangeAvailable } from '@/lib/availability'
import { listingEditPath, listingPublicPath, formatRating } from '@/lib/listings'
import { requestThreadPath } from '@/lib/messages'
import { formatDate, formatPriceMinor, formatPricePerDay } from '@/lib/search'
import type { ListingDetail, ListingQuote } from '@/types/listing-detail'

const PACKAGE_LABELS: Record<string, string> = {
  '1_day': 'Dnevna cena',
  '3_days': 'Paket od 3 dana',
  '7_days': 'Paket od 7 dana',
}

export interface BookingCardProps {
  listing: ListingDetail
  from: string | null
  to: string | null
  onDatesChange: (from: string | null, to: string | null) => void
  onStartRequest: () => void
  existingConversationId?: string | null
  /** The thread exists but its booking is finished - a new request is allowed. */
  canRequestAgain?: boolean
  contactActionsPending?: boolean
  initialQuote?: ListingQuote | null
  /**
   * `plain` on the copies inside a dialog, which must not carry the test hooks
   * - two elements answering to `contact-owner-button` is an ambiguous
   * selector, not a redundant one.
   */
  variant?: 'sticky' | 'plain'
}

/**
 * Price, dates and the request button (doc 04 §13).
 *
 * Every figure here comes from the server. The card holds the two dates and
 * nothing else - it never multiplies a price by a day count locally, because a
 * total the browser computed is a total the browser can change, and the number
 * shown has to be the number charged (doc 04 §13.2).
 */
export default function BookingCard({
  listing,
  from,
  to,
  onDatesChange,
  onStartRequest,
  existingConversationId = null,
  canRequestAgain = false,
  contactActionsPending = false,
  initialQuote = null,
  variant = 'sticky',
}: BookingCardProps) {
  const router = useRouter()
  const { user } = useAuthSession()
  const [calendarOpen, setCalendarOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const showTestIds = variant === 'sticky'

  const quoteView = useListingQuoteView(listing.id, from, to, initialQuote)
  const quote = quoteView.quote
  const panel = quoteView.panel
  const rating = formatRating(listing.rating_avg)

  // Doc 04 §13.1, "Sopstveni oglas": the whole card is replaced rather than
  // disabled - the owner's business here is managing, not renting.
  if (listing.is_own_listing) {
    return (
      <aside className="rounded-xl border border-border bg-card p-5">
        <p className="m-0 text-base font-semibold text-card-foreground">Ovo je tvoj oglas</p>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Vidiš ga onako kako ga vide drugi.
        </p>
        <div className="flex flex-col gap-2">
          <Button asChild>
            <Link href={listingEditPath(listing.id)}>Izmeni oglas</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/profile/requests">Vidi zahteve</Link>
          </Button>
        </div>
      </aside>
    )
  }

  if (listing.status !== 'published') {
    return (
      <aside className="rounded-xl border border-border bg-muted p-5">
        <p className="m-0 text-sm font-medium text-foreground">Ovaj oglas trenutno nije aktivan.</p>
      </aside>
    )
  }

  const hasDates = Boolean(from && to)
  const unavailable = quote.data && !quote.data.is_available
  const suggestion =
    quote.data?.suggested_start && quote.data.suggested_end
      ? { start: quote.data.suggested_start, end: quote.data.suggested_end }
      : null

  const loginNext = listingPublicPath(listing.slug, { from, to })

  const handleContact = () => {
    if (contactActionsPending) return
    if (!user) {
      router.push(`/auth/login?next=${encodeURIComponent(loginNext)}`)
      return
    }
    if (existingConversationId && !canRequestAgain) {
      router.push(requestThreadPath(existingConversationId))
      return
    }
    onStartRequest()
  }

  return (
    <>
      {/* The one surface on the page that reads as raised: everything else is a
          document, this is the control. Sticky positioning belongs to whoever
          places the card, not to the card - `variant` only decides whether the
          test hooks are on, so the same component can appear in a dialog
          without colliding with the copy in the page. */}
      <aside className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(24,24,27,0.04),0_14px_32px_-20px_rgba(24,24,27,0.35)]">
        <div className="flex items-baseline justify-between gap-3">
          <p className="m-0 text-2xl font-semibold tracking-tight text-card-foreground">
            {formatPricePerDay(listing.price_1_day_minor)}
          </p>
          {rating && listing.rating_count > 0 ? (
            <p className="m-0 flex items-center gap-1 text-[13px] text-muted-foreground">
              <StarIcon
                className="size-3.5 fill-accent-orange-500 text-accent-orange-500"
                aria-hidden
              />
              {rating} ({listing.rating_count})
            </p>
          ) : null}
        </div>

        {/* The package ladder argues for longer rentals, so it belongs before
            the dates are picked - after that the quote below is the truth. */}
        {panel === 'tiers' ? <PriceTiers listing={listing} /> : null}

        <button
          type="button"
          onClick={() => setCalendarOpen(true)}
          className="mt-4 grid w-full cursor-pointer grid-cols-2 overflow-hidden rounded-lg border border-input bg-card p-0 text-left transition-colors hover:border-zinc-400"
        >
          <span className="border-r border-input px-3 py-2">
            <span className="block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Preuzimanje
            </span>
            <span className="block text-sm text-card-foreground">
              {from ? formatDate(from) : 'Izaberi'}
            </span>
          </span>
          <span className="px-3 py-2">
            <span className="block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Vraćanje
            </span>
            <span className="block text-sm text-card-foreground">
              {to ? formatDate(to) : 'Izaberi'}
            </span>
          </span>
        </button>

        {panel === 'skeleton' ? <QuoteSkeleton showTestId={showTestIds} /> : null}

        {panel === 'quote' && quote.data ? (
          <div className="mt-4">
            <p className="m-0 text-sm font-medium text-card-foreground">
              {quote.data.days_count} {quote.data.days_count === 1 ? 'dan' : 'dana'}
            </p>

            <dl className="mt-3 mb-0 space-y-2 text-sm">
              {quote.data.price_breakdown.map((entry) => (
                <div key={entry.package} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">
                    {PACKAGE_LABELS[entry.package] ?? entry.package}
                    {entry.count > 1 ? ` × ${entry.count}` : ''}
                  </dt>
                  <dd className="m-0">{formatPriceMinor(entry.amount_minor)}</dd>
                </div>
              ))}

              <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold text-card-foreground">
                <dt>Ukupno</dt>
                <dd className="m-0">{formatPriceMinor(quote.data.rental_price_minor)}</dd>
              </div>
            </dl>
          </div>
        ) : null}

        {unavailable ? (
          <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5">
            <p className="m-0 flex items-start gap-2 text-[13px] font-medium text-destructive">
              <AlertCircleIcon className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
              Ti datumi nisu slobodni.
            </p>
            {suggestion ? (
              <button
                type="button"
                onClick={() => onDatesChange(suggestion.start, suggestion.end)}
                className="mt-2 cursor-pointer border-none bg-transparent p-0 text-[13px] font-semibold text-brand-700 underline underline-offset-2"
              >
                Najbliži slobodan termin: {formatDate(suggestion.start)} -{' '}
                {formatDate(suggestion.end)}
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 flex flex-col gap-2">
          {contactActionsPending ? (
            <div data-testid={showTestIds ? 'contact-actions-skeleton' : undefined} className="flex flex-col gap-2">
              <Skeleton className="h-11 w-full rounded-md" />
              <Skeleton className="h-11 w-full rounded-md" />
            </div>
          ) : existingConversationId && canRequestAgain ? (
            <>
              <Button
                onClick={onStartRequest}
                disabled={Boolean(hasDates && unavailable)}
                data-testid={showTestIds ? 'request-again-button' : undefined}
              >
                Pošalji novi zahtev
              </Button>
              <Button variant="secondary" asChild>
                <Link href={requestThreadPath(existingConversationId)}>Otvori razgovor</Link>
              </Button>
            </>
          ) : existingConversationId ? (
            <Button className="bg-brand-500 hover:bg-brand-600" asChild>
              <Link
                href={requestThreadPath(existingConversationId)}
                data-testid={showTestIds ? 'open-conversation-button' : undefined}
              >
                Otvori razgovor
              </Link>
            </Button>
          ) : (
            <>
              <Button
                onClick={handleContact}
                disabled={Boolean(hasDates && unavailable)}
                data-testid={showTestIds ? 'contact-owner-button' : undefined}
              >
                Pošalji zahtev
              </Button>
              <Button variant="secondary" onClick={handleContact} data-testid={showTestIds ? 'send-message-button' : undefined}>
                Pošalji poruku
              </Button>
            </>
          )}
        </div>

        {/* Doc 04 §13: the sentence that makes the request feel safe to send. */}
        <p className="mt-3 mb-0 flex items-start gap-2 text-center text-[13px] text-muted-foreground">
          <InfoIcon className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
          Zahtev ništa ne košta. Cenu najma plaćaš direktno vlasniku, kako se dogovorite.
        </p>
      </aside>

      <Dialog open={calendarOpen} onOpenChange={setCalendarOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md md:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarIcon className="size-5" aria-hidden />
              Izaberi period
            </DialogTitle>
          </DialogHeader>

          <DateRangePicker
            layout={isDesktop ? 'split' : 'stack'}
            from={from}
            to={to}
            unavailable={listing.unavailable_dates}
            onChange={onDatesChange}
          />

          <Button
            onClick={() => setCalendarOpen(false)}
            disabled={!from || !to || !isRangeAvailable(from, to, listing.unavailable_dates)}
          >
            {from && to ? 'Potvrdi' : 'Izaberi oba datuma'}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}

function QuoteSkeleton({ showTestId }: { showTestId: boolean }) {
  return (
    <div
      className="mt-4"
      data-testid={showTestId ? 'quote-skeleton' : undefined}
      aria-busy="true"
    >
      <span className="sr-only">Računam cenu</span>
      <Skeleton className="h-5 w-16" />
      <div className="mt-3 space-y-2">
        <div className="flex justify-between gap-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-16" />
        </div>
        <div className="flex justify-between gap-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-16" />
        </div>
        <div className="flex justify-between gap-4">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-14" />
        </div>
        <div className="flex justify-between gap-4 border-t border-border pt-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-20" />
        </div>
      </div>
    </div>
  )
}
