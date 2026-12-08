import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/http.ts'

/**
 * Soft-deletes the caller's account (decision 8.12.2026).
 *
 * snd_soft_delete_account does the work in one transaction: refuses while a
 * booking is active, closes open requests, hides listings, prefixes the email,
 * releases the phone, bans the auth user and revokes every session.
 */

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method not allowed' }, 405, corsHeaders)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const authHeader = req.headers.get('Authorization')
  if (!supabaseUrl || !anonKey || !authHeader) {
    return jsonResponse({ error: 'UNAUTHENTICATED' }, 401, corsHeaders)
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser()

  if (userError || !user) {
    return jsonResponse({ error: 'UNAUTHENTICATED' }, 401, corsHeaders)
  }

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!serviceKey) {
    console.error('account-delete: service role key missing')
    return jsonResponse({ error: 'INTERNAL' }, 500, corsHeaders)
  }
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Checked here as well as in the RPC, for a clear answer before any work.
  const { count: activeBookings, error: bookingsError } = await admin
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .or(`renter_id.eq.${user.id},owner_id.eq.${user.id}`)
    .in('status', ['booked', 'picked_up'])

  if (bookingsError) {
    console.error('account-delete: bookings', bookingsError)
    return jsonResponse({ error: 'INTERNAL' }, 500, corsHeaders)
  }
  if ((activeBookings ?? 0) > 0) {
    return jsonResponse({ error: 'ACTIVE_BOOKINGS' }, 409, corsHeaders)
  }

  const { data, error } = await admin.rpc('snd_soft_delete_account', { p_user_id: user.id })
  if (error) {
    if ((error.message ?? '').includes('ACTIVE_BOOKINGS')) {
      return jsonResponse({ error: 'ACTIVE_BOOKINGS' }, 409, corsHeaders)
    }
    console.error('account-delete: rpc failed', error)
    return jsonResponse({ error: 'INTERNAL' }, 500, corsHeaders)
  }

  return jsonResponse({ data }, 200, corsHeaders)
})
