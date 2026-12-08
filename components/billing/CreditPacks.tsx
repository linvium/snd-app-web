'use client'

import Link from 'next/link'
import { CoinsIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { useAuthSession } from '@/context/AuthContext'
import { useStartBillingCheckout } from '@/hooks/billing'
import { creditPackSavingsPercent, creditUnitPriceMinor, formatCreditCount } from '@/lib/billing'
import { ApiError } from '@/lib/search'
import { formatPriceMinor } from '@/lib/search/search.helpers'
import type { CreditPack } from '@/types/billing'

/**
 * The price list: the credit packs.
 *
 * Shown on the public /pricing page and inside the manager's billing page, so
 * it decides for itself what a button does - a guest is sent to sign in and
 * back, a signed-in owner goes straight to checkout.
 */
export function CreditPacks({ packs, loginNext }: { packs: CreditPack[]; loginNext: string }) {
  const { user } = useAuthSession()
  const checkout = useStartBillingCheckout()

  const pendingKey = checkout.isPending ? (checkout.variables?.itemKey ?? null) : null
  const loginHref = `/auth/login?next=${encodeURIComponent(loginNext)}`
  const sortedPacks = [...packs].sort((a, b) => a.credits - b.credits)

  const buy = (itemKey: string) => {
    checkout.mutate(
      { kind: 'credits', itemKey },
      {
        onError: (error) => {
          toast.error(
            error instanceof ApiError
              ? error.message
              : 'Plaćanje nije moglo da se otvori. Pokušaj ponovo.'
          )
        },
      }
    )
  }

  return (
    <div className="flex flex-col gap-12">
      <section id="credits" aria-labelledby="credits-heading" data-testid="pricing-packs" className="scroll-mt-24">
        <h2 id="credits-heading" className="m-0 text-xl font-semibold tracking-[-0.01em] text-foreground">
          Paketi kredita
        </h2>
        <p className="mt-1 mb-5 max-w-[640px] text-sm leading-relaxed text-muted-foreground">
          Jedan kredit je jedan oglas. Kredit se troši pri objavi, a oglas zatim ostaje otključan -
          možeš ga arhivirati i vratiti bez novog kredita. Krediti ne ističu, a veći paket je
          jeftiniji po kreditu.
        </p>

        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {sortedPacks.map((pack) => {
            const unitPrice = creditUnitPriceMinor(pack)
            const savings = creditPackSavingsPercent(pack, sortedPacks)

            return (
              <li
                key={pack.key}
                data-testid="credit-pack-card"
                data-pack={pack.key}
                data-unit-price-minor={unitPrice}
                className="flex flex-col rounded-xl border border-border bg-card p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    aria-hidden
                    className="grid size-9 place-items-center rounded-lg bg-warning-soft text-accent-orange-600"
                  >
                    <CoinsIcon className="size-[18px]" strokeWidth={1.8} />
                  </span>
                  {savings ? (
                    <span
                      data-testid="credit-pack-savings"
                      className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700"
                    >
                      Ušteda {savings}%
                    </span>
                  ) : null}
                </div>

                <h3 className="mt-3 mb-0 text-base font-semibold text-card-foreground">
                  {formatCreditCount(pack.credits)}
                </h3>
                <p className="mt-1 mb-0 text-[22px] leading-tight font-semibold tracking-tight text-card-foreground">
                  {formatPriceMinor(pack.price_minor)}
                </p>
                <p className="mt-0.5 mb-4 text-[13px] text-muted-foreground">
                  {formatPriceMinor(unitPrice)} po kreditu
                </p>

                <div className="mt-auto">
                  {user ? (
                    <Button
                      fullWidth
                      variant="secondary"
                      data-testid="credit-pack-buy"
                      loading={pendingKey === pack.key}
                      disabled={checkout.isPending}
                      onClick={() => buy(pack.key)}
                    >
                      Kupi
                    </Button>
                  ) : (
                    <Button asChild fullWidth variant="secondary">
                      <Link href={loginHref}>Kupi</Link>
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
