import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { RATE_LIMIT_MESSAGES, rateLimitKind, rateLimitResponse } from '@/lib/api/rate-limit'

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20261208073557_rate_limits.sql'),
  'utf8'
)

describe('rateLimitKind', () => {
  it.each([
    ['RATE_LIMITED:messages', 'messages'],
    ['RATE_LIMITED:requests', 'requests'],
    ['RATE_LIMITED:reports', 'reports'],
    ['RATE_LIMITED:listings', 'listings'],
  ])('reads %s', (message, kind) => {
    expect(rateLimitKind({ message })).toBe(kind)
  })

  it('ignores other errors and unknown limits', () => {
    expect(rateLimitKind({ message: 'NOT_FOUND' })).toBeNull()
    expect(rateLimitKind({ message: 'RATE_LIMITED:unknown' })).toBeNull()
    expect(rateLimitKind(null)).toBeNull()
  })
})

describe('rateLimitResponse', () => {
  it('answers 429 with the wording for that limit', async () => {
    const response = rateLimitResponse({ message: 'P0001: RATE_LIMITED:messages' })
    expect(response?.status).toBe(429)
    const body = await response!.json()
    expect(body.error).toEqual({ code: 'RATE_LIMITED', message: RATE_LIMIT_MESSAGES.messages })
  })

  it('returns null for anything else, so the caller keeps its own mapping', () => {
    expect(rateLimitResponse({ message: 'DATES_TAKEN' })).toBeNull()
  })
})

describe('rate limit migration', () => {
  it('limits every kind the API knows how to word', () => {
    for (const kind of Object.keys(RATE_LIMIT_MESSAGES)) {
      expect(migration).toContain(`RATE_LIMITED:${kind}`)
    }
  })

  it('never limits writes without a signed-in user (service role, webhooks, jobs)', () => {
    const guards = migration.match(/if auth\.uid\(\) is null/g) ?? []
    expect(guards).toHaveLength(4)
  })

  it('keeps the trigger functions off the REST API', () => {
    expect(migration.match(/revoke execute on function public\.snd_rate_limit_\w+\(\) from public, anon, authenticated;/g)).toHaveLength(4)
  })

  it('limits only text messages, so system and request messages always go through', () => {
    expect(migration).toContain("new.type <> 'text'")
  })
})
