import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import robots from '@/app/robots'
import nextConfig from '@/next.config'

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20261207215333_lock_down_direct_writes.sql'),
  'utf8'
)

describe('direct-write lock-down migration', () => {
  it.each(['bookings', 'reviews', 'messages', 'payments', 'kyc_verifications', 'conversations'])(
    'takes INSERT/UPDATE/DELETE on %s away from signed-in users',
    (table) => {
      expect(migration).toMatch(
        new RegExp(`revoke insert, update, delete on public\\.${table} from authenticated;`)
      )
    }
  )

  it('keeps listing ratings and counters out of the owner-writable columns', () => {
    const grant = migration.match(/grant update \(([^)]*)\) on public\.listings/)
    expect(grant).not.toBeNull()
    const columns = grant![1]
    for (const column of ['rating_avg', 'rating_count', 'view_count', 'favorite_count', 'owner_id']) {
      expect(columns).not.toContain(column)
    }
    for (const column of ['title', 'status', 'deleted_at', 'price_1_day_minor']) {
      expect(columns).toContain(column)
    }
  })

  it('lets the favorite counter trigger write as definer and rebuilds the counts', () => {
    expect(migration).toContain('alter function public.update_listing_favorite_count() security definer;')
    expect(migration).toMatch(/update public\.listings l\s+set favorite_count/)
  })

  it('leaves mark-as-read and image reordering possible', () => {
    expect(migration).toContain(
      'grant update (renter_unread_count, owner_unread_count) on public.conversations to authenticated;'
    )
    expect(migration).toContain('grant update (sort_order) on public.listing_images to authenticated;')
  })
})

describe('robots.txt', () => {
  it('keeps crawlers out of private and API routes and points at the sitemap', () => {
    const result = robots()
    const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules
    const disallow = ([] as string[]).concat(rule.disallow ?? [])
    for (const path of ['/api/', '/auth/', '/profile', '/messages', '/kyc/']) {
      expect(disallow).toContain(path)
    }
    expect(disallow).not.toContain('/listings/')
    expect(result.sitemap).toMatch(/\/sitemap\.xml$/)
  })
})

describe('security headers', () => {
  it('sends the baseline headers on every route and hides the framework header', async () => {
    expect(nextConfig.poweredByHeader).toBe(false)
    const entries = await nextConfig.headers!()
    const all = entries.find((entry) => entry.source === '/:path*')
    expect(all).toBeDefined()
    const keys = all!.headers.map((header) => header.key)
    expect(keys).toEqual(
      expect.arrayContaining([
        'X-Content-Type-Options',
        'X-Frame-Options',
        'Referrer-Policy',
        'Permissions-Policy',
        'Strict-Transport-Security',
      ])
    )
    const permissions = all!.headers.find((header) => header.key === 'Permissions-Policy')!.value
    // The map's "near me" needs geolocation on our own origin.
    expect(permissions).toContain('geolocation=(self)')
  })
})
