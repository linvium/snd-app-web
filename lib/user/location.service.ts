import { toSerbianLatin } from '@/lib/geo/script.helpers'
import { createClient } from '@/lib/supabase/client'
import { fuzzCoordinates, locationInUseMessage } from '@/lib/user/location.fuzz'
import type { SndLocation, AddLocationInput } from '@/types'

function latinizeLocation(location: SndLocation): SndLocation {
  return {
    ...location,
    street: toSerbianLatin(location.street),
    city: toSerbianLatin(location.city),
  }
}

const getClient = () => createClient()

export const locationService = {
  getLocations: async (): Promise<SndLocation[]> => {
    const supabase = getClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Nije prijavljen')

    const { data, error } = await supabase
      .from('locations')
      .select('*')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) throw error
    return (data as SndLocation[]).map(latinizeLocation)
  },

  addLocation: async (input: AddLocationInput): Promise<SndLocation> => {
    const supabase = getClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Nije prijavljen')

    const { count } = await supabase
      .from('locations')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .is('deleted_at', null)

    if ((count ?? 0) >= 10) {
      throw new Error('Možeš imati najviše 10 lokacija.')
    }

    const isDefault = (count ?? 0) === 0 ? true : (input.is_default ?? false)

    if (isDefault) {
      await supabase.from('locations').update({ is_default: false }).eq('user_id', user.id)
    }

    const { approxLat, approxLng } = fuzzCoordinates(input.latitude, input.longitude)

    const { data, error } = await supabase
      .from('locations')
      .insert({
        user_id: user.id,
        label: input.label,
        street: toSerbianLatin(input.street),
        city: toSerbianLatin(input.city),
        postal_code: input.postal_code ?? null,
        country_code: 'RS',
        latitude: input.latitude,
        longitude: input.longitude,
        approx_latitude: approxLat,
        approx_longitude: approxLng,
        is_default: isDefault,
      })
      .select()
      .single()

    if (error) throw error
    return latinizeLocation(data as SndLocation)
  },

  deleteLocation: async (locationId: string): Promise<void> => {
    const supabase = getClient()

    // A live listing must keep a pickup point: deleting the location it uses
    // left the listing pointing at a deleted row.
    const { data: links, error: linkError } = await supabase
      .from('listing_locations')
      .select('listing_id, listings!inner(title, status, deleted_at)')
      .eq('location_id', locationId)

    if (linkError) throw linkError
    const blocking = (links ?? [])
      .map((row) => (row as unknown as { listings: { title: string | null; status: string; deleted_at: string | null } }).listings)
      .filter(
        (listing) =>
          listing && (listing.status === 'published' || listing.status === 'paused') && !listing.deleted_at
      )
    if (blocking.length > 0) {
      throw new Error(locationInUseMessage(blocking.map((listing) => listing.title ?? 'Oglas')))
    }

    const { data: removed, error } = await supabase
      .from('locations')
      .update({ deleted_at: new Date().toISOString(), is_default: false })
      .eq('id', locationId)
      .select('user_id, is_default')
      .maybeSingle()

    if (error) throw error

    // Deleting the default must not leave the user without one.
    const wasDefault = (removed as { is_default?: boolean } | null)?.is_default
    const { data: remaining } = await supabase
      .from('locations')
      .select('id, is_default')
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
    const rows = (remaining ?? []) as { id: string; is_default: boolean }[]
    if ((wasDefault || !rows.some((row) => row.is_default)) && rows.length > 0) {
      await supabase.from('locations').update({ is_default: true }).eq('id', rows[0].id)
    }
  },

  setDefaultLocation: async (locationId: string): Promise<void> => {
    const supabase = getClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Nije prijavljen')

    await supabase.from('locations').update({ is_default: false }).eq('user_id', user.id)
    const { error } = await supabase
      .from('locations')
      .update({ is_default: true })
      .eq('id', locationId)
    if (error) throw error
  },
}
