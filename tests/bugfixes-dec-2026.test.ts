import { describe, expect, it } from 'vitest'

import {
  handoverAvailableFrom,
  isTooEarlyForHandover,
  localTodayIso,
  rentalGroup,
} from '@/lib/bookings'
import {
  canRequestListingAgain,
  isActiveBookingStatus,
  latestRequestMessageId,
  pastRequestLabel,
  ticketPriceBreakdownLabel,
} from '@/lib/messages'
import { MANAGER_NAV, MANAGER_RENTALS, managerSubpageTitle } from '@/lib/profiles'
import {
  EMPTY_SEARCH_PARAMS,
  parseSearchParamsFromUrl,
  sameSearchIgnoringPage,
  searchUrlQuery,
} from '@/lib/search'
import { SEARCH_MAP_TILE_URL } from '@/lib/search/map.clustering'
import { BOOKING_STATUSES } from '@/types/booking'

describe('search paging stays out of the URL', () => {
  it('ignores ?page= when reading the address bar', () => {
    const params = parseSearchParamsFromUrl(new URLSearchParams('page=6&q=bušilica'))
    expect(params.page).toBe(1)
    expect(params.q).toBe('bušilica')
  })

  it('never writes page into the query string', () => {
    const query = searchUrlQuery({ ...EMPTY_SEARCH_PARAMS, q: 'šator', page: 4 })
    expect(query).not.toContain('page')
    expect(query).toContain('q=')
  })

  it('treats searches that differ only by page as the same', () => {
    const base = { ...EMPTY_SEARCH_PARAMS, q: 'kamera' }
    expect(sameSearchIgnoringPage({ ...base, page: 3 }, { ...base, page: 1 })).toBe(true)
    expect(sameSearchIgnoringPage({ ...base, page: 3 }, { ...base, q: 'dron' })).toBe(false)
    expect(sameSearchIgnoringPage(base, { ...base, mapOpen: true })).toBe(false)
  })
})

describe('search map tiles', () => {
  it('uses a provider that needs no API key', () => {
    expect(SEARCH_MAP_TILE_URL).not.toContain('cartocdn')
    expect(SEARCH_MAP_TILE_URL).toContain('{z}/{x}/{y}')
  })
})

describe('isActiveBookingStatus', () => {
  it('is true only while a booking still ties renter and item', () => {
    const active = BOOKING_STATUSES.filter((status) => isActiveBookingStatus(status))
    expect(active).toEqual(['requested', 'booked', 'picked_up'])
    expect(isActiveBookingStatus(null)).toBe(false)
    expect(isActiveBookingStatus(undefined)).toBe(false)
  })
})

describe('canRequestListingAgain', () => {
  const base = { conversationId: 'c1', fetchSucceeded: true }

  it('allows a new request once the previous booking is finished', () => {
    for (const status of ['returned', 'rated', 'declined', 'expired', 'cancelled_by_renter', 'cancelled_by_owner']) {
      expect(canRequestListingAgain({ ...base, bookingStatus: status })).toBe(true)
    }
  })

  it('keeps "Otvori razgovor" while a booking is open', () => {
    for (const status of ['requested', 'booked', 'picked_up']) {
      expect(canRequestListingAgain({ ...base, bookingStatus: status })).toBe(false)
    }
  })

  it('is false without a thread or before the thread list loaded', () => {
    expect(canRequestListingAgain({ ...base, conversationId: null, bookingStatus: 'rated' })).toBe(false)
    expect(canRequestListingAgain({ ...base, fetchSucceeded: false, bookingStatus: 'rated' })).toBe(false)
  })

  it('allows a request when the thread has no booking at all (message only)', () => {
    expect(canRequestListingAgain({ ...base, bookingStatus: null })).toBe(true)
  })
})

describe('request cards in a reused thread', () => {
  const messages = [
    { id: 'm1', type: 'system_booking_requested' },
    { id: 'm2', type: 'text' },
    { id: 'm3', type: 'booking_accepted' },
    { id: 'm4', type: 'system_booking_requested' },
    { id: 'm5', type: 'text' },
  ]

  it('picks the newest request as the live ticket', () => {
    expect(latestRequestMessageId(messages)).toBe('m4')
  })

  it('handles the legacy booking_request type and threads without a request', () => {
    expect(latestRequestMessageId([{ id: 'a', type: 'booking_request' }])).toBe('a')
    expect(latestRequestMessageId([{ id: 'a', type: 'text' }])).toBeNull()
    expect(latestRequestMessageId([])).toBeNull()
  })

  it('labels an earlier request with its own dates', () => {
    expect(pastRequestLabel({ start_date: '2026-12-09', end_date: '2026-12-11' })).toBe(
      'Raniji zahtev za 9–11. dec'
    )
    expect(pastRequestLabel({ start_date: null, end_date: null })).toBe('Raniji zahtev')
    expect(pastRequestLabel(null)).toBe('Raniji zahtev')
    expect(pastRequestLabel({ start_date: 42 })).toBe('Raniji zahtev')
  })
})

describe('ticketPriceBreakdownLabel', () => {
  const price = (minor: number) => `${minor / 100} RSD`
  const days = (count: number) => `${count} dana`

  it('shows the multiplication only when it adds up', () => {
    expect(ticketPriceBreakdownLabel(80000, 2, 160000, price, days)).toBe('800 RSD × 2 dana')
  })

  it('names a cheaper package instead of a wrong product', () => {
    expect(ticketPriceBreakdownLabel(80000, 3, 208000, price, days)).toBe('Paketna cena za 3 dana')
  })

  it('falls back when the duration label is missing', () => {
    expect(ticketPriceBreakdownLabel(80000, 7, 416000, price, () => null)).toBe(
      'Paketna cena za 7 dana'
    )
  })
})

describe('handover date guard', () => {
  it('opens the day before the term starts', () => {
    expect(handoverAvailableFrom('2026-12-15')).toBe('2026-12-14')
    expect(handoverAvailableFrom('2027-01-01')).toBe('2026-12-31')
    expect(handoverAvailableFrom('2028-03-01')).toBe('2028-02-29')
    expect(handoverAvailableFrom(null)).toBeNull()
    expect(handoverAvailableFrom('nope')).toBeNull()
  })

  it('blocks marking a pickup a week early (the 9–11 Dec booking rated on 7 Dec)', () => {
    expect(isTooEarlyForHandover('2026-12-09', '2026-12-07')).toBe(true)
    expect(isTooEarlyForHandover('2026-12-09', '2026-12-08')).toBe(false)
    expect(isTooEarlyForHandover('2026-12-09', '2026-12-12')).toBe(false)
    expect(isTooEarlyForHandover(null, '2026-12-07')).toBe(false)
  })

  it('formats the local calendar day', () => {
    expect(localTodayIso(new Date(2026, 11, 7, 23, 30))).toBe('2026-12-07')
    expect(localTodayIso(new Date(2026, 0, 3, 0, 5))).toBe('2026-01-03')
  })
})

describe('rentalGroup ("Moji najmovi" tabs)', () => {
  const today = '2026-12-07'

  it('puts finished and cancelled bookings in their tabs', () => {
    expect(rentalGroup('returned', '2026-12-01', '2026-12-03', today)).toBe('past')
    expect(rentalGroup('rated', '2026-12-09', '2026-12-11', today)).toBe('past')
    for (const status of ['declined', 'expired', 'cancelled_by_renter', 'cancelled_by_owner']) {
      expect(rentalGroup(status, null, null, today)).toBe('cancelled')
    }
  })

  it('splits booked terms by date', () => {
    expect(rentalGroup('booked', '2026-12-15', '2026-12-17', today)).toBe('upcoming')
    expect(rentalGroup('booked', '2026-12-07', '2026-12-09', today)).toBe('active')
    expect(rentalGroup('booked', '2026-12-01', '2026-12-03', today)).toBe('past')
  })

  it('treats a pending request as upcoming and an item that is out as active', () => {
    expect(rentalGroup('requested', '2026-12-15', '2026-12-17', today)).toBe('upcoming')
    expect(rentalGroup('requested', null, null, today)).toBe('upcoming')
    expect(rentalGroup('picked_up', '2026-12-01', '2026-12-03', today)).toBe('active')
  })
})

describe('Moji najmovi navigation', () => {
  it('has its own rail entry and page title', () => {
    const item = MANAGER_NAV.find((entry) => entry.key === 'rentals')
    expect(item?.href).toBe(MANAGER_RENTALS)
    expect(MANAGER_RENTALS).toBe('/profile/rentals')
    expect(managerSubpageTitle('/profile/rentals')).toBe('Moji najmovi')
  })
})

describe('location fuzzing (200–500 m)', () => {
  it('stays within 200–500 m at Serbian latitudes in every direction', async () => {
    const { fuzzCoordinates, FUZZ_MIN_METERS, FUZZ_MAX_METERS } = await import('@/lib/user/location.fuzz')
    const { haversineMeters } = await import('@/lib/search')

    for (const lat of [42.0, 44.8, 45.26, 46.1]) {
      for (let step = 0; step <= 16; step += 1) {
        for (const distanceRoll of [0, 0.5, 0.999]) {
          const rolls = [step / 16, distanceRoll]
          const { approxLat, approxLng } = fuzzCoordinates(lat, 20.4, () => rolls.shift() ?? 0)
          const meters = haversineMeters({ lat, lng: 20.4 }, { lat: approxLat, lng: approxLng })
          expect(meters).toBeGreaterThanOrEqual(FUZZ_MIN_METERS - 1)
          expect(meters).toBeLessThanOrEqual(FUZZ_MAX_METERS + 1)
        }
      }
    }
  })
})

describe('locationInUseMessage', () => {
  it('names the listing that still uses the location', async () => {
    const { locationInUseMessage } = await import('@/lib/user/location.fuzz')
    expect(locationInUseMessage(['Caterpillar'])).toBe(
      'Ovu lokaciju koristi oglas „Caterpillar". Prvo mu promeni mesto preuzimanja.'
    )
  })

  it('lists two and counts the rest', async () => {
    const { locationInUseMessage } = await import('@/lib/user/location.fuzz')
    expect(locationInUseMessage(['A', 'B', 'C', 'C'])).toBe(
      'Ovu lokaciju koriste oglasi „A", „B" i još 1. Prvo im promeni mesto preuzimanja.'
    )
  })
})

describe('safeNextPath (login ?next=)', () => {
  it('keeps same-site paths with their query', async () => {
    const { safeNextPath } = await import('@/lib/auth')
    expect(safeNextPath('/profile/rentals')).toBe('/profile/rentals')
    expect(safeNextPath('/listings/imt-539?from=2026-12-14&to=2026-12-16')).toBe(
      '/listings/imt-539?from=2026-12-14&to=2026-12-16'
    )
  })

  it('refuses anything that would leave the site', async () => {
    const { safeNextPath } = await import('@/lib/auth')
    for (const bad of [
      'https://evil.com',
      '//evil.com',
      '/\\evil.com',
      '\\\\evil.com',
      'javascript:alert(1)',
      ' //evil.com',
      '/%0a//evil.com',
      'evil.com',
    ]) {
      const result = safeNextPath(bad)
      expect(result.startsWith('/')).toBe(true)
      expect(result.startsWith('//')).toBe(false)
      expect(result).not.toContain('evil.com/')
    }
    expect(safeNextPath('https://evil.com')).toBe('/')
    expect(safeNextPath('//evil.com')).toBe('/')
    expect(safeNextPath(null)).toBe('/')
    expect(safeNextPath('')).toBe('/')
  })
})

describe('escaping user text written as raw markup', () => {
  it('escapes HTML for map pins and tooltips', async () => {
    const { escapeHtml } = await import('@/lib/security/escape')
    expect(escapeHtml('"><img src=x onerror=alert(1)>')).toBe(
      '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;'
    )
    expect(escapeHtml("Kuća & 'bašta' `x`")).toBe('Kuća &amp; &#39;bašta&#39; &#96;x&#96;')
    expect(escapeHtml(null)).toBe('')
    expect(escapeHtml(800)).toBe('800')
  })

  it('keeps JSON-LD inside its script tag and identical once parsed', async () => {
    const { jsonForScriptTag } = await import('@/lib/security/escape')
    const data = { name: '</script><script>alert(1)</script>', note: 'a & b > c\u2028d' }
    const out = jsonForScriptTag(data)
    expect(out).not.toContain('</script')
    expect(out).not.toContain('<')
    expect(out).not.toContain('\u2028')
    expect(JSON.parse(out)).toEqual(data)
  })
})

describe('nextImageSortOrder', () => {
  it('puts a new photo after the highest position', async () => {
    const { nextImageSortOrder } = await import('@/lib/listings/listings.images')
    expect(nextImageSortOrder(null, 0)).toBe(0)
    expect(nextImageSortOrder(2, 3)).toBe(3)
    // A gap after a deleted photo is not refilled with a duplicate.
    expect(nextImageSortOrder(4, 3)).toBe(5)
    // Rows that all collided on 0 (the old bug) still move forward.
    expect(nextImageSortOrder(0, 3)).toBe(3)
  })
})

describe('invalidPackagePrices (draft autosave)', () => {
  it('flags the package prices the database would refuse', async () => {
    const { invalidPackagePrices } = await import('@/lib/listings/listings.validation')
    expect(invalidPackagePrices({ price1: 100000, price3: 350000, price7: null })).toEqual(['price_3_days_minor'])
    expect(invalidPackagePrices({ price1: 100000, price3: 270000, price7: 600000 })).toEqual([])
    expect(invalidPackagePrices({ price1: 100000, price3: 270000, price7: 700000 })).toEqual(['price_7_days_minor'])
    // 7 days must also beat three 3-day packages.
    expect(invalidPackagePrices({ price1: 100000, price3: 200000, price7: 650000 })).toEqual(['price_7_days_minor'])
  })

  it('lets packages through while the daily price is still empty', async () => {
    const { invalidPackagePrices } = await import('@/lib/listings/listings.validation')
    expect(invalidPackagePrices({ price1: null, price3: 999999, price7: 999999 })).toEqual([])
  })
})

describe('reviewSubmittedNote', () => {
  it('waits for the other side until both reviews are published', async () => {
    const { reviewSubmittedNote } = await import('@/lib/messages')
    expect(reviewSubmittedNote(false)).toContain('kada i druga strana oceni')
    expect(reviewSubmittedNote(undefined)).toContain('kada i druga strana oceni')
    expect(reviewSubmittedNote(true)).toBe('Obe ocene su objavljene. Hvala!')
  })
})

describe('isListingVisibleOnDetail', () => {
  it('shows non-published listings only to their owner', async () => {
    const { isListingVisibleOnDetail } = await import('@/lib/listings/listings.detail.server')
    expect(isListingVisibleOnDetail('published', 'o', null)).toBe(true)
    expect(isListingVisibleOnDetail('published', 'o', 'r')).toBe(true)
    for (const status of ['paused', 'archived', 'draft', 'rejected']) {
      expect(isListingVisibleOnDetail(status, 'o', 'r')).toBe(false)
      expect(isListingVisibleOnDetail(status, 'o', null)).toBe(false)
      expect(isListingVisibleOnDetail(status, 'o', 'o')).toBe(true)
    }
  })
})

describe('withInitialDot', () => {
  it('adds the dot after a trailing last-name initial only', async () => {
    const { withInitialDot } = await import('@/lib/profiles/display-name')
    expect(withInitialDot('Office M')).toBe('Office M.')
    expect(withInitialDot('Ćiro Š')).toBe('Ćiro Š.')
    expect(withInitialDot('Office M.')).toBe('Office M.')
    expect(withInitialDot('Mitch')).toBe('Mitch')
    expect(withInitialDot('Korisnik')).toBe('Korisnik')
    expect(withInitialDot('Ana Marija')).toBe('Ana Marija')
  })
})

describe('validateDeclineReason', () => {
  it('treats an empty or blank note as no note', async () => {
    const { validateDeclineReason } = await import('@/lib/messages/request-review.helpers')
    expect(validateDeclineReason(null)).toEqual({ reason: null, error: null })
    expect(validateDeclineReason('   ')).toEqual({ reason: null, error: null })
  })

  it('trims the note and rejects one over the limit', async () => {
    const { validateDeclineReason, DECLINE_REASON_MAX } = await import('@/lib/messages/request-review.helpers')
    expect(validateDeclineReason('  zauzeto  ')).toEqual({ reason: 'zauzeto', error: null })
    expect(validateDeclineReason('x'.repeat(DECLINE_REASON_MAX)).error).toBeNull()
    expect(validateDeclineReason('x'.repeat(DECLINE_REASON_MAX + 1)).error).toContain(String(DECLINE_REASON_MAX))
  })
})

describe('expireStaleRequests throttle', () => {
  it('runs at most once a minute and never after the function is known missing', async () => {
    const { shouldRunExpiry } = await import('@/lib/bookings/bookings.expiry')
    expect(shouldRunExpiry(60_000, 0, false)).toBe(true)
    expect(shouldRunExpiry(30_000, 0, false)).toBe(false)
    expect(shouldRunExpiry(120_000, 0, true)).toBe(false)
  })

  it('calls the database function and goes quiet when it does not exist yet', async () => {
    const { expireStaleRequests, resetExpiryThrottle } = await import('@/lib/bookings/bookings.expiry')
    resetExpiryThrottle()
    let calls = 0
    const missing = {
      rpc: async () => {
        calls += 1
        return { error: { code: 'PGRST202', message: 'not found' } }
      },
    } as unknown as import('@supabase/supabase-js').SupabaseClient
    await expireStaleRequests(missing, 100_000)
    await expireStaleRequests(missing, 500_000)
    expect(calls).toBe(1)
    resetExpiryThrottle()
  })
})

describe('auth next across registration', () => {
  const memory = () => {
    const data = new Map<string, string>()
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    }
  }

  it('links registration with the page the guest came from', async () => {
    const { registerHrefWithNext } = await import('@/lib/auth/auth.redirect')
    expect(registerHrefWithNext('/listings/imt')).toBe('/auth/register?next=%2Flistings%2Fimt')
    expect(registerHrefWithNext('/')).toBe('/auth/register')
  })

  it('remembers a safe path once and hands it back at the end of onboarding', async () => {
    const { rememberAuthNext, takeAuthNext } = await import('@/lib/auth/auth.redirect')
    const store = memory()
    rememberAuthNext('/listings/imt?from=2099-01-01', store)
    expect(takeAuthNext('/profile', store)).toBe('/listings/imt?from=2099-01-01')
    expect(takeAuthNext('/profile', store)).toBe('/profile')
  })

  it('never stores or returns an outside address', async () => {
    const { rememberAuthNext, takeAuthNext } = await import('@/lib/auth/auth.redirect')
    const store = memory()
    rememberAuthNext('https://evil.example', store)
    expect(takeAuthNext('/profile', store)).toBe('/profile')
    store.setItem('snd.auth-next', '//evil.example')
    expect(takeAuthNext('/profile', store)).toBe('/profile')
  })
})
