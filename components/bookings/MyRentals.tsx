'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ImageIcon, KeyRoundIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyRentals } from '@/hooks/bookings'
import { rentalGroup } from '@/lib/bookings'
import { listingPublicPath } from '@/lib/listings'
import {
  bookingStatusPill,
  ratedStatusPill,
  requestThreadPath,
  type BookingPillTone,
} from '@/lib/messages'
import { formatDate, formatPriceMinor } from '@/lib/search'
import { cn } from '@/lib/utils'
import type { RentalGroup, RenterRental } from '@/types/booking'

const TABS: readonly { key: RentalGroup; label: string; empty: string }[] = [
  { key: 'active', label: 'Aktivni', empty: 'Trenutno nemaš ništa iznajmljeno.' },
  { key: 'upcoming', label: 'Predstojeći', empty: 'Nema zahteva ni dogovorenih termina.' },
  { key: 'past', label: 'Završeni', empty: 'Još nemaš završenih najmova.' },
  { key: 'cancelled', label: 'Otkazani', empty: 'Nema odbijenih ni otkazanih zahteva.' },
] as const

const PILL_TONE: Record<BookingPillTone, string> = {
  wait: 'bg-warning-soft text-amber-700',
  ok: 'bg-brand-50 text-brand-600',
  done: 'bg-muted text-muted-foreground',
  late: 'bg-red-50 text-destructive',
}

/**
 * "Moji najmovi" - the renter's side of every booking. Until now a renter only
 * had the inbox, which shows threads (one per item), not rentals.
 */
export function MyRentals() {
  const rentals = useMyRentals()
  // Until the user picks a tab, open the first one that has something in it.
  const [pickedTab, setPickedTab] = useState<RentalGroup | null>(null)

  const grouped = useMemo(() => {
    const groups: Record<RentalGroup, RenterRental[]> = {
      active: [],
      upcoming: [],
      past: [],
      cancelled: [],
    }
    for (const rental of rentals.data ?? []) {
      groups[rentalGroup(rental.status, rental.start_date, rental.end_date)].push(rental)
    }
    return groups
  }, [rentals.data])

  if (rentals.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" data-testid="rentals-skeleton">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  if (rentals.isError) {
    return (
      <section className="rounded-xl border border-border bg-card px-5 py-8 text-center">
        <p className="m-0 text-sm text-destructive">Nismo mogli da učitamo tvoje najmove.</p>
        <Button variant="secondary" className="mt-3" onClick={() => rentals.refetch()}>
          Pokušaj ponovo
        </Button>
      </section>
    )
  }

  if ((rentals.data ?? []).length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card px-5 py-8 text-center">
        <span className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-brand-50 text-brand-600">
          <KeyRoundIcon className="size-5" strokeWidth={1.8} aria-hidden />
        </span>
        <p className="mb-1 text-base font-semibold text-foreground" data-testid="rentals-empty">
          Još ništa nisi iznajmio.
        </p>
        <p className="mb-4 text-sm text-muted-foreground">
          Kad pošalješ zahtev za neki predmet, ovde pratiš njegov status.
        </p>
        <Button asChild>
          <Link href="/search">Pretraži predmete</Link>
        </Button>
      </section>
    )
  }

  const tab = pickedTab ?? TABS.find((item) => grouped[item.key].length > 0)?.key ?? 'active'
  const items = grouped[tab]
  const emptyCopy = TABS.find((item) => item.key === tab)?.empty

  return (
    <div data-testid="rentals">
      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter najmova">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            data-testid={`rentals-tab-${item.key}`}
            onClick={() => setPickedTab(item.key)}
            className={cn(
              'cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors',
              tab === item.key
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : 'border-border bg-card text-zinc-600 hover:bg-muted'
            )}
          >
            {item.label}
            <span className={cn('ml-1.5', tab === item.key ? 'text-white/70' : 'text-zinc-400')}>
              {grouped[item.key].length}
            </span>
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
          {emptyCopy}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {items.map((rental) => (
            <RentalRow key={rental.id} rental={rental} />
          ))}
        </ul>
      )}
    </div>
  )
}

function RentalRow({ rental }: { rental: RenterRental }) {
  const pill = ratedStatusPill(rental) ?? bookingStatusPill(rental.status)
  const listingHref =
    rental.listing.slug && rental.listing.is_available ? listingPublicPath(rental.listing.slug) : null
  const group = rentalGroup(rental.status, rental.start_date, rental.end_date)
  const finished = group === 'past' || group === 'cancelled'
  const dates =
    rental.start_date && rental.end_date
      ? `${formatDate(rental.start_date)} – ${formatDate(rental.end_date)}`
      : 'Bez datuma'

  return (
    <li
      data-testid="rental-row"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
          {rental.listing.thumbnail_url ? (
            <Image
              src={rental.listing.thumbnail_url}
              alt={rental.listing.title}
              fill
              sizes="64px"
              className="object-cover"
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-zinc-300">
              <ImageIcon className="size-6" strokeWidth={1.5} aria-hidden />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="m-0 truncate text-[15px] font-semibold text-card-foreground">
            {listingHref ? (
              <Link href={listingHref} className="text-inherit no-underline hover:underline">
                {rental.listing.title}
              </Link>
            ) : (
              rental.listing.title
            )}
          </p>
          <p className="m-0 truncate text-[13px] text-muted-foreground">
            {rental.owner.display_name} · {dates}
            {rental.days_count ? ` · ${rental.days_count} ${rental.days_count === 1 ? 'dan' : 'dana'}` : ''}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {pill ? (
              <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', PILL_TONE[pill.tone])}>
                {pill.label}
              </span>
            ) : null}
            {rental.rental_price_minor > 0 ? (
              <span className="text-[13px] font-semibold text-card-foreground">
                {formatPriceMinor(rental.rental_price_minor)}
              </span>
            ) : null}
            <span className="text-[11px] text-zinc-400">#{rental.reference}</span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 gap-2 sm:flex-col sm:items-stretch">
        {rental.conversation_id ? (
          <Button variant="secondary" size="sm" asChild>
            <Link href={requestThreadPath(rental.conversation_id)}>Razgovor</Link>
          </Button>
        ) : null}
        {finished && listingHref ? (
          <Button size="sm" asChild>
            <Link href={listingHref} data-testid="rent-again">
              Iznajmi ponovo
            </Link>
          </Button>
        ) : null}
      </div>
    </li>
  )
}
