const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function utcTodayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const parsed = Date.parse(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
}

/** Inclusive night/day count: 20–22 → 3. Both dates required. */
export function inclusiveDaysCount(from: string | null | undefined, to: string | null | undefined): number | null {
  if (!from || !to) return null
  if (!isIsoDate(from) || !isIsoDate(to) || to < from) return null
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  return Math.round((end - start) / 86_400_000) + 1
}

/**
 * Internal snapshot only. Uses the 1-day rate and ignores 3/7-day packages,
 * so it must never be shown as "ukupno" in the UI.
 */
export function estimateRentalPriceMinor(
  daysCount: number | null | undefined,
  price1DayMinor: number
): number {
  if (daysCount == null || daysCount <= 0 || !Number.isFinite(price1DayMinor)) return 0
  return daysCount * price1DayMinor
}

export function previewMessage(body: string, maxLength = 160): string {
  const trimmed = body.trim()
  if (trimmed.length <= maxLength) return trimmed
  return trimmed.slice(0, maxLength)
}

/**
 * Which tab of "Moji najmovi" a booking belongs to.
 *
 * - active: the item is with the renter, or the agreed term is running today
 * - upcoming: waiting for the owner, or agreed for later dates
 * - past: returned / rated, or an agreed term whose end date has passed
 * - cancelled: declined, expired or cancelled by either side
 */
export function rentalGroup(
  status: string,
  startDate: string | null,
  endDate: string | null,
  todayIso: string = utcTodayIso()
): 'active' | 'upcoming' | 'past' | 'cancelled' {
  switch (status) {
    case 'picked_up':
      return 'active'
    case 'returned':
    case 'rated':
      return 'past'
    case 'declined':
    case 'expired':
    case 'cancelled_by_renter':
    case 'cancelled_by_owner':
      return 'cancelled'
    case 'booked':
      if (endDate && endDate < todayIso) return 'past'
      if (startDate && startDate <= todayIso) return 'active'
      return 'upcoming'
    default:
      return 'upcoming'
  }
}

/**
 * First day the owner may mark the item as handed over: the day before the
 * term starts (an evening pickup). Null when the booking has no dates.
 * Mirrors the TOO_EARLY check in snd_mark_booking_picked_up.
 */
export function handoverAvailableFrom(startDate: string | null): string | null {
  if (!startDate) return null
  const date = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

export function isTooEarlyForHandover(startDate: string | null, todayIso: string): boolean {
  const from = handoverAvailableFrom(startDate)
  return from !== null && todayIso < from
}

/** Today as YYYY-MM-DD in the viewer's own time zone. */
export function localTodayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}
