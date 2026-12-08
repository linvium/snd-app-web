import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const sql = readFileSync(
  join(__dirname, '../supabase/migrations/20261208085111_proposal_emails.sql'),
  'utf8'
)

describe('date proposal emails', () => {
  it('adds the three templates', () => {
    for (const key of ['booking_dates_proposed', 'booking_proposal_accepted', 'booking_proposal_declined']) {
      expect(sql).toContain(`'${key}'`)
    }
  })

  it('emails the renter when the owner proposes dates', () => {
    const fn = sql.slice(sql.indexOf('function public.snd_respond_to_rental_request'))
    expect(fn).toMatch(/'booking_dates_proposed',\s*v_booking\.renter_id/)
    expect(fn).toContain("'proposed_range'")
  })

  it('emails the owner when the renter answers the proposal', () => {
    const fn = sql.slice(sql.indexOf('function public.snd_respond_to_date_proposal'))
    expect(fn).toMatch(
      /'booking_proposal_accepted' else 'booking_proposal_declined' end,\s*v_booking\.owner_id/
    )
    // The range is captured before the proposal columns are cleared.
    expect(fn.indexOf('v_proposed_range :=')).toBeLessThan(fn.indexOf('set start_date = proposed_start_date'))
  })
})
