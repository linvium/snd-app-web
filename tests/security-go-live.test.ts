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

describe('account soft delete (8.12.2026)', () => {
  const sql = readFileSync(
    join(__dirname, '../supabase/migrations/20261208160703_account_soft_delete.sql'),
    'utf8'
  )

  it('only the service role can delete an account', () => {
    expect(sql).toMatch(/revoke all on function public\.snd_soft_delete_account\(uuid\) from public, anon, authenticated/)
    expect(sql).toMatch(/grant execute on function public\.snd_soft_delete_account\(uuid\) to service_role/)
  })

  it('refuses while a booking is active and bans + signs out the auth user', () => {
    expect(sql).toContain("raise exception 'ACTIVE_BOOKINGS'")
    // GoTrue cannot scan 'infinity' (500 on /user), so the follow-up migration
    // bans until a real date and drops the password.
    const fix = readFileSync(
      join(__dirname, '../supabase/migrations/20261208163310_account_soft_delete_ban_date.sql'),
      'utf8'
    )
    expect(fix).toContain("banned_until = ''2999-12-31 00:00:00+00'', encrypted_password = ''''")
    expect(fix).toContain("set banned_until = '2999-12-31 00:00:00+00'")
    expect(sql).toContain('delete from auth.sessions where user_id = p_user_id')
    expect(sql).toContain("then 'deleted+' || v_stamp || '+' || lower(v_user.email)")
  })

  it('stops mail to deleted accounts', () => {
    expect(sql).toMatch(/where id = p_to_user_id and status = 'deleted'/)
  })
})

describe('credits only, no subscription plans (8.12.2026)', () => {
  const sql = readFileSync(
    join(__dirname, '../supabase/migrations/20261208173803_credits_only_no_subscriptions.sql'),
    'utf8'
  )

  it('switches every plan off and refuses a new plan order', () => {
    expect(sql).toContain('update public.billing_plans set is_active = false')
    expect(sql).toContain("raise exception ''VALIDATION_FAILED''")
  })

  it('leaves no published page talking about a subscription', () => {
    expect(sql).toContain("lower(content) like '%pretplat%'")
    expect(sql).toContain("raise exception 'subscription copy still on: %'")
  })
})

describe('credit history is paged and private (8.12.2026)', () => {
  const sql = readFileSync(
    join(__dirname, '../supabase/migrations/20261208180207_credit_history_paginated.sql'),
    'utf8'
  )

  it('reads only the caller\'s own movements, a capped page at a time', () => {
    expect(sql).toContain('where tx.user_id = v_user_id')
    expect(sql).toContain('least(greatest(coalesce(p_page_size, 5), 1), 50)')
    expect(sql).toContain("raise exception 'UNAUTHENTICATED'")
  })

  it('is not callable anonymously', () => {
    expect(sql).toContain('from public, anon;')
    expect(sql).toContain('to authenticated;')
  })
})
