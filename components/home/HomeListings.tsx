'use client'

import Link from 'next/link'
import { ArrowRightIcon } from 'lucide-react'

import ListingCard, { ListingCardSkeleton } from '@/components/listings/ListingCard'
import { useHomeListings } from '@/hooks/home'
import { HOME_LATEST_COUNT } from '@/lib/home/home-listings.helpers'

export default function HomeListings() {
  const { listings, isPending, isError } = useHomeListings()

  if (isError || (!isPending && listings.length === 0)) return null

  return (
    <section data-testid="home-listings-latest" className="px-4 py-8 md:px-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold text-card-foreground">Najnovije</h2>
        <Link
          href="/search"
          data-testid="home-listings-see-all"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 no-underline hover:underline"
        >
          Prikaži sve
          <ArrowRightIcon className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {isPending
          ? Array.from({ length: HOME_LATEST_COUNT }, (_, index) => (
              <ListingCardSkeleton key={index} />
            ))
          : listings.map((listing, index) => (
              <ListingCard key={listing.id} listing={listing} priority={index < 6} />
            ))}
      </div>
    </section>
  )
}
