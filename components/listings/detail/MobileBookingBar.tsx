'use client'

import { useState } from 'react'

import BookingCard from '@/components/listings/detail/BookingCard'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useListingQuoteView } from '@/hooks/listings'
import { formatDateRange, formatPriceMinor, formatPricePerDay } from '@/lib/search'
import type { ListingDetail, ListingQuote } from '@/types/listing-detail'

/**
 * The fixed bar on phones (doc 04 §2.2).
 *
 * Sits above the bottom navigation rather than replacing it, so the page's own
 * action never covers the way out of the page. It summarises what is already
 * chosen - dates and total - and opens the full card for anything more.
 */
export default function MobileBookingBar({
  listing,
  from,
  to,
  onDatesChange,
  onStartRequest,
  existingConversationId,
  canRequestAgain = false,
  contactActionsPending,
  initialQuote = null,
}: {
  listing: ListingDetail
  from: string | null
  to: string | null
  onDatesChange: (from: string | null, to: string | null) => void
  onStartRequest: () => void
  existingConversationId?: string | null
  canRequestAgain?: boolean
  contactActionsPending?: boolean
  initialQuote?: ListingQuote | null
}) {
  const [open, setOpen] = useState(false)
  const { quote, panel } = useListingQuoteView(listing.id, from, to, initialQuote)

  // The owner has no bar: their actions live in the card itself (doc 04 §13.1).
  if (listing.is_own_listing || listing.status !== 'published') return null

  const dateLabel = formatDateRange(from, to)

  return (
    <>
      <div className="fixed right-0 bottom-[calc(56px+env(safe-area-inset-bottom))] left-0 z-30 flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 md:hidden">
        <div className="min-w-0">
          <p className="m-0 text-sm font-semibold text-card-foreground">
            {formatPricePerDay(listing.price_1_day_minor)}
          </p>
          {dateLabel ? (
            <div className="m-0 flex items-center gap-1.5 truncate text-[13px] text-muted-foreground">
              <span className="truncate">{dateLabel}</span>
              {quote.data ? ` · ${formatPriceMinor(quote.data.rental_price_minor)}` : null}
              {panel === 'skeleton' ? <Skeleton className="h-3 w-14" /> : null}
            </div>
          ) : (
            <p className="m-0 text-[13px] text-muted-foreground">Izaberi datume</p>
          )}
        </div>

        <Button className="flex-none" onClick={() => setOpen(true)}>
          Rezerviši
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Rezervacija</DialogTitle>
          </DialogHeader>

          <BookingCard
            listing={listing}
            from={from}
            to={to}
            onDatesChange={onDatesChange}
            onStartRequest={() => {
              setOpen(false)
              onStartRequest()
            }}
            existingConversationId={existingConversationId}
            canRequestAgain={canRequestAgain}
            contactActionsPending={contactActionsPending}
            initialQuote={initialQuote}
            variant="plain"
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
