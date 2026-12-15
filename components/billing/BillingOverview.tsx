'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CoinsIcon,
  Loader2Icon,
  XCircleIcon,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { CreditPacks } from '@/components/billing/CreditPacks'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useBillingCatalog,
  useBillingOrder,
  useBillingSummary,
  useConfirmBillingOrder,
  useCreditHistory,
} from '@/hooks/billing'
import {
  BILLING_PATH,
  BILLING_TOKEN_RE,
  MANUAL_BILLING_CONFIRM,
  creditHistoryPageCount,
  creditTransactionLabel,
  formatBillingDate,
  formatCreditCount,
  formatCreditDelta,
} from '@/lib/billing'
import { ApiError } from '@/lib/search'
import { cn } from '@/lib/utils'
import type { BillingSummary } from '@/types/billing'

/** How long to wait on the provider's webhook before saying so out loud. */
const CONFIRMATION_GRACE_MS = 60_000

type NoticeTone = 'ok' | 'wait' | 'late'

const NOTICE_TONE: Record<NoticeTone, string> = {
  ok: 'border-brand-200 bg-brand-50 text-brand-700',
  wait: 'border-border bg-card text-card-foreground',
  late: 'border-warning/40 bg-warning-soft text-amber-900',
}

function Notice({
  tone,
  icon: Icon,
  title,
  detail,
  action,
}: {
  tone: NoticeTone
  icon: LucideIcon
  title: string
  detail: string
  action?: React.ReactNode
}) {
  return (
    <section
      role="status"
      data-testid="billing-order-notice"
      data-tone={tone}
      className={cn('flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3', NOTICE_TONE[tone])}
    >
      <Icon className={cn('size-5 shrink-0', tone === 'wait' && 'animate-spin')} strokeWidth={1.9} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm font-semibold">{title}</p>
        <p className="mt-0.5 mb-0 text-[13px] opacity-90">{detail}</p>
      </div>
      {action}
    </section>
  )
}

/**
 * What happened to the order the owner just came back from.
 *
 * The provider's redirect is a hint, not proof: the order is settled by the
 * webhook, so a return with `status=success` polls until the order itself says
 * it was paid rather than announcing a purchase that has not landed yet.
 */
function OrderNotice({ token, returned }: { token: string; returned: 'success' | 'cancelled' | null }) {
  const [waitedTooLong, setWaitedTooLong] = useState(false)
  const awaiting = returned === 'success' && !waitedTooLong
  const order = useBillingOrder(token, { awaitingConfirmation: awaiting })
  const confirm = useConfirmBillingOrder()

  useEffect(() => {
    if (returned !== 'success') return
    const timer = window.setTimeout(() => setWaitedTooLong(true), CONFIRMATION_GRACE_MS)
    return () => window.clearTimeout(timer)
  }, [returned])

  if (order.isPending) return <Skeleton className="h-16 w-full rounded-xl" />
  if (!order.data) return null

  const data = order.data

  if (data.status === 'paid') {
    return (
      <Notice
        tone="ok"
        icon={CheckCircle2Icon}
        title="Uplata je prošla"
        detail={`Na nalog je dodato ${formatCreditCount(data.credits ?? 0)}.`}
      />
    )
  }

  if (awaiting && data.status === 'pending') {
    return (
      <Notice
        tone="wait"
        icon={Loader2Icon}
        title="Potvrđujemo uplatu"
        detail="Ovo traje nekoliko sekundi. Ne zatvaraj stranicu."
      />
    )
  }

  const detail =
    returned === 'cancelled'
      ? 'Plaćanje je prekinuto i ništa nije naplaćeno.'
      : waitedTooLong
        ? 'Nismo dobili potvrdu uplate. Ako je novac skinut, javi se podršci.'
        : data.status === 'expired' || data.status === 'cancelled'
          ? 'Porudžbina više ne važi. Izaberi paket ponovo.'
          : (data.last_error ?? 'Porudžbina čeka uplatu.')

  return (
    <Notice
      tone="late"
      icon={XCircleIcon}
      title={data.item_name ?? 'Porudžbina'}
      detail={detail}
      action={
        MANUAL_BILLING_CONFIRM && data.status === 'pending' ? (
          <Button
            size="sm"
            variant="secondary"
            data-testid="billing-confirm-order"
            loading={confirm.isPending}
            onClick={() =>
              confirm.mutate(token, {
                onError: (error) =>
                  toast.error(
                    error instanceof ApiError ? error.message : 'Uplata nije potvrđena. Pokušaj ponovo.'
                  ),
              })
            }
          >
            Označi kao plaćeno (test)
          </Button>
        ) : null
      }
    />
  )
}

function CardHeading({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <h2 className="m-0 flex items-center gap-2 text-[11px] font-semibold tracking-[0.09em] text-muted-foreground uppercase">
      <Icon className="size-4" strokeWidth={1.9} aria-hidden />
      {children}
    </h2>
  )
}

function CreditsCard({ summary }: { summary: BillingSummary }) {
  return (
    <section data-testid="billing-credits" className="flex flex-col rounded-xl border border-border bg-card p-5">
      <CardHeading icon={CoinsIcon}>Krediti</CardHeading>
      <p
        className="mt-3 mb-0 text-[28px] leading-none font-semibold tracking-tight text-card-foreground"
        data-testid="billing-credit-balance"
      >
        {formatCreditCount(summary.credit_balance)}
      </p>
      <p className="mt-2 mb-4 text-[13px] leading-relaxed text-muted-foreground">
        Jedan kredit je jedan objavljen oglas. Otključanih oglasa: {summary.unlocked_listings}.
      </p>
      <div className="mt-auto">
        <Button asChild size="sm" variant="secondary">
          <Link href="#credits">Kupi kredite</Link>
        </Button>
      </div>
    </section>
  )
}

/**
 * What happened to the owner's credits, newest first, five at a time - a busy
 * owner can have hundreds of movements, and the page should not grow with them.
 */
function CreditHistory() {
  const [page, setPage] = useState(1)
  const history = useCreditHistory(page)

  if (history.isPending) return <Skeleton className="h-40 w-full rounded-xl" />
  if (history.isError || !history.data) {
    return <p className="m-0 text-sm text-destructive">Istorija kredita trenutno nije dostupna.</p>
  }

  const { items, total, page_size: pageSize } = history.data
  if (total === 0) return null

  const pages = creditHistoryPageCount(total, pageSize)
  const current = Math.min(page, pages)

  return (
    <section
      data-testid="billing-history"
      aria-busy={history.isFetching}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <h2 className="m-0 border-b border-border px-5 py-3 text-sm font-semibold text-card-foreground">
        Istorija kredita
      </h2>
      <ul className={cn('m-0 list-none divide-y divide-border p-0', history.isFetching && 'opacity-60')}>
        {items.map((transaction) => (
          <li
            key={transaction.id}
            data-testid="billing-history-row"
            className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
          >
            <span className="min-w-0">
              <span className="block truncate text-card-foreground">{creditTransactionLabel(transaction)}</span>
              <span className="block text-[12px] text-muted-foreground">
                {formatBillingDate(transaction.created_at)}
              </span>
            </span>
            <span
              className={cn(
                'shrink-0 font-semibold tabular-nums',
                transaction.delta > 0 ? 'text-brand-700' : 'text-muted-foreground'
              )}
            >
              {formatCreditDelta(transaction.delta)}
            </span>
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <nav
          aria-label="Strane istorije kredita"
          className="flex items-center justify-between gap-3 border-t border-border px-5 py-2.5"
        >
          <Button
            size="sm"
            variant="ghost"
            data-testid="billing-history-newer"
            disabled={current <= 1 || history.isFetching}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeftIcon className="size-4" aria-hidden />
            Novije
          </Button>
          <span className="text-[13px] text-muted-foreground" data-testid="billing-history-page">
            {current} / {pages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            data-testid="billing-history-older"
            disabled={current >= pages || history.isFetching}
            onClick={() => setPage(current + 1)}
          >
            Starije
            <ChevronRightIcon className="size-4" aria-hidden />
          </Button>
        </nav>
      ) : null}
    </section>
  )
}

/**
 * The owner's billing page: their credits, the price list to buy more, and -
 * below it - what they spent them on.
 */
export function BillingOverview() {
  const params = useSearchParams()
  const orderToken = params.get('order')
  const statusParam = params.get('status')
  const returned = statusParam === 'success' || statusParam === 'cancelled' ? statusParam : null

  const summary = useBillingSummary()
  const catalog = useBillingCatalog()

  return (
    <div className="flex flex-col gap-6" data-testid="billing-overview">
      <div>
        <h1 className="m-0 hidden text-[22px] font-normal text-foreground lg:block">Krediti</h1>
        <p className="mt-1 mb-0 text-sm text-muted-foreground">
          Iznajmljivanje je besplatno - plaćaš samo objavljivanje oglasa.
        </p>
      </div>

      {orderToken && BILLING_TOKEN_RE.test(orderToken) ? (
        <OrderNotice key={orderToken} token={orderToken} returned={returned} />
      ) : null}

      {summary.isPending ? (
        <Skeleton className="h-44 w-full rounded-xl md:max-w-[calc(50%-0.5rem)]" />
      ) : summary.isError || !summary.data ? (
        <p className="m-0 text-sm text-destructive">Nismo mogli da učitamo kredite. Pokušaj ponovo.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <CreditsCard summary={summary.data} />
        </div>
      )}

      <div className="mt-2">
        {catalog.data ? (
          <CreditPacks packs={catalog.data.packs} loginNext={BILLING_PATH} />
        ) : catalog.isError ? (
          <p className="m-0 text-sm text-destructive">Cenovnik trenutno nije dostupan.</p>
        ) : (
          <Skeleton className="h-72 w-full rounded-xl" />
        )}
      </div>

      <CreditHistory />
    </div>
  )
}
