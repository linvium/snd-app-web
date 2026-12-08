'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { PhoneField } from '@/components/auth/PhoneField'
import { AvatarUploadField } from '@/components/profile/AvatarUploadField'
import { NOTIFICATION_EMAIL_HINT, NotificationEmailForm } from '@/components/profile/NotificationEmailForm'
import { Button } from '@/components/ui/button'
import { PageLoading } from '@/components/ui/page-loading'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TextField } from '@/components/ui/text-field'
import {
  useCurrentUser,
  useLocations,
  useSetDefaultLocation,
  useUpdateProfile,
  useUploadAvatar,
} from '@/hooks/user'
import { ApiError } from '@/lib/search'
import {
  DEFAULT_PHONE_COUNTRY_CODE,
  SETTINGS_LOCATIONS,
  SETTINGS_PROFILE,
  isValidPhone,
  normalizePhone,
  splitPhone,
} from '@/lib/profiles'
import { cn } from '@/lib/utils'

export default function EditProfilePage() {
  const router = useRouter()
  const { data: user, isLoading: userLoading } = useCurrentUser()
  const { data: locations = [], isLoading: locationsLoading } = useLocations()
  const updateProfile = useUpdateProfile()
  const uploadAvatar = useUploadAvatar()
  const setDefaultLocation = useSetDefaultLocation()
  // The rest of the app (search, map, profile overview) reads locations.is_default,
  // so that is the source of truth for this picker - not the unused
  // user_profiles.primary_location_id it used to read and write on its own.
  const currentDefaultId = locations.find((location) => location.is_default)?.id ?? ''

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneCountryCode, setPhoneCountryCode] = useState(DEFAULT_PHONE_COUNTRY_CODE)
  const [about, setAbout] = useState('')
  const [primaryLocationId, setPrimaryLocationId] = useState('')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  // The phone the account signed up with is verified; changing it is not a profile edit.
  const phoneLocked = Boolean(user?.phone_verified_at)
  const lockedPhone = user?.phone ? `+${user.phone.replace(/^\+/, '')}` : ''
  const [savedMessage, setSavedMessage] = useState('')
  const previewUrlRef = useRef<string | null>(null)

  useEffect(() => {
    if (!user?.user_profiles) return
    const profile = user.user_profiles
    setFirstName(profile.first_name ?? '')
    setLastName(profile.last_name ?? '')
    setDisplayName(profile.display_name ?? '')
    const storedPhone = splitPhone(profile.phone)
    setPhone(storedPhone.local)
    setPhoneCountryCode(storedPhone.countryCode)
    setAbout(profile.about ?? '')
    if (!avatarFile) setAvatarPreview(profile.avatar_url ?? null)
  }, [user, avatarFile])

  useEffect(() => {
    setPrimaryLocationId(currentDefaultId)
  }, [currentDefaultId])

  useEffect(() => {
    return () => {
      if (previewUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    }
  }, [])

  const suggestedDisplayName = (() => {
    const first = firstName.trim()
    const last = lastName.trim()
    if (first && last) return `${first} ${last.charAt(0).toUpperCase()}.`
    if (first) return first
    return ''
  })()

  const validate = () => {
    const next: Record<string, string> = {}
    if (firstName.length > 100) next.firstName = 'Ime ne može biti duže od 100 karaktera.'
    if (lastName.length > 100) next.lastName = 'Prezime ne može biti duže od 100 karaktera.'
    if (displayName.length > 120) next.displayName = 'Prikazano ime ne može biti duže od 120 karaktera.'
    if (about.length > 1000) next.about = 'Tekst o meni ne može biti duži od 1000 karaktera.'

    const trimmedPhone = phone.trim()
    if (!phoneLocked && trimmedPhone) {
      const normalized = normalizePhone(trimmedPhone, phoneCountryCode)
      if (!isValidPhone(normalized)) {
        next.phone = 'Unesi ispravan broj telefona.'
      }
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleAvatarSelected = (file: File) => {
    setErrors((current) => {
      const next = { ...current }
      delete next.avatar
      return next
    })
    if (previewUrlRef.current?.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrlRef.current)
    }
    const previewUrl = URL.createObjectURL(file)
    previewUrlRef.current = previewUrl
    setAvatarFile(file)
    setAvatarPreview(previewUrl)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavedMessage('')
    if (!validate()) return

    const normalizedPhone = !phoneLocked && phone.trim() ? normalizePhone(phone, phoneCountryCode) : ''

    try {
      if (avatarFile) {
        await uploadAvatar.mutateAsync(avatarFile)
      }
      await updateProfile.mutateAsync({
        first_name: firstName.trim() || null,
        last_name: lastName.trim() || null,
        display_name: displayName.trim() || null,
        ...(phoneLocked ? {} : { phone: normalizedPhone || null }),
        about: about.trim() || null,
        primary_location_id: primaryLocationId || null,
      })
      if (primaryLocationId && primaryLocationId !== currentDefaultId) {
        await setDefaultLocation.mutateAsync(primaryLocationId)
      }
      setSavedMessage('Sačuvano')
      setTimeout(() => router.push(SETTINGS_PROFILE), 600)
    } catch {
      // error surfaced via mutation isError
    }
  }

  const saving = updateProfile.isPending || uploadAvatar.isPending || setDefaultLocation.isPending
  const saveError =
    (uploadAvatar.error instanceof ApiError
      ? uploadAvatar.error.message
      : uploadAvatar.error instanceof Error
        ? uploadAvatar.error.message
        : null) ||
    (updateProfile.error instanceof ApiError
      ? updateProfile.error.message
      : (updateProfile.error as Error)?.message)

  if (userLoading || locationsLoading) {
    return <PageLoading>Učitavanje…</PageLoading>
  }

  return (
    <div>
      <h1 className="mb-6 hidden text-[22px] font-normal text-foreground lg:block">Izmeni profil</h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]" data-testid="edit-profile-form">
        <div className="flex items-start gap-4">
          <AvatarUploadField
            previewUrl={avatarPreview}
            error={errors.avatar}
            disabled={saving}
            onFileSelected={handleAvatarSelected}
            onError={(message) => setErrors((current) => ({ ...current, avatar: message }))}
          />

          <div
            className="flex min-w-0 flex-1 flex-col gap-[18px]"
            data-testid="profile-name-fields"
          >
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="Ime"
                name="first_name"
                value={firstName}
                maxLength={100}
                error={errors.firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <TextField
                label="Prezime"
                name="last_name"
                value={lastName}
                maxLength={100}
                error={errors.lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>

            <TextField
              label="Prikazano ime"
              name="display_name"
              value={displayName}
              maxLength={120}
              error={errors.displayName}
              helperText={
                suggestedDisplayName
                  ? `Ako ostaviš prazno, prikazivaće se: '${suggestedDisplayName}'`
                  : 'Ako ostaviš prazno, prikazivaće se ime iz naloga.'
              }
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
        </div>

        {phoneLocked ? (
          <div className="flex w-full flex-col gap-1.5">
            <Label htmlFor="phone" className="text-sm font-medium text-foreground">
              Telefon
            </Label>
            <Input id="phone" name="phone" type="tel" value={lockedPhone} readOnly disabled />
            <p className="m-0 text-[13px] text-muted-foreground">
              Ovaj broj si potvrdio pri registraciji i ne može se menjati.
            </p>
          </div>
        ) : (
          <PhoneField
            value={phone}
            onChange={setPhone}
            countryCode={phoneCountryCode}
            onCountryCodeChange={setPhoneCountryCode}
            error={errors.phone}
          />
        )}

        {/* Phone sign-ups have no address; notifications only go out by email. */}
        <div id="notification-email" className="flex w-full scroll-mt-24 flex-col gap-1.5">
          {user?.email ? (
            <>
              <Label htmlFor="account-email" className="text-sm font-medium text-foreground">
                Mejl
              </Label>
              <Input id="account-email" type="email" value={user.email} readOnly disabled />
              <p className="m-0 text-[13px] text-muted-foreground">{NOTIFICATION_EMAIL_HINT}</p>
            </>
          ) : (
            <NotificationEmailForm />
          )}
        </div>

        <div className="flex w-full flex-col gap-1.5">
          <Label htmlFor="about" className="text-sm font-medium text-foreground">
            O meni
          </Label>
          <textarea
            id="about"
            name="about"
            value={about}
            maxLength={1000}
            rows={5}
            aria-invalid={errors.about ? true : undefined}
            onChange={(e) => setAbout(e.target.value)}
            className={cn(
              'w-full resize-y rounded-md border border-input bg-card px-3.5 py-3 font-sans text-base leading-normal text-card-foreground outline-none transition-colors',
              'focus-visible:border-brand-500 focus-visible:ring-3 focus-visible:ring-brand-100',
              'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20'
            )}
          />
          <div className="flex justify-between gap-2">
            {errors.about ? (
              <p className="m-0 text-[13px] text-destructive">{errors.about}</p>
            ) : (
              <span />
            )}
            <p className="m-0 text-[13px] text-muted-foreground">{about.length}/1000</p>
          </div>
        </div>

        <div className="flex w-full flex-col gap-1.5">
          <Label htmlFor="primary_location_id" className="text-sm font-medium text-foreground">
            Podrazumevana lokacija
          </Label>
          {locations.length === 0 ? (
            <p className="m-0 text-sm text-muted-foreground">
              Najpre{' '}
              <Link href={SETTINGS_LOCATIONS} className="font-semibold text-brand-600">
                dodaj lokaciju
              </Link>
            </p>
          ) : (
            <select
              id="primary_location_id"
              name="primary_location_id"
              value={primaryLocationId}
              onChange={(e) => setPrimaryLocationId(e.target.value)}
              className="h-11 w-full rounded-md border border-input bg-card px-3.5 text-base text-card-foreground outline-none focus-visible:border-brand-500 focus-visible:ring-3 focus-visible:ring-brand-100"
            >
              <option value="">Nije izabrano</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.label} - {location.street}, {location.city}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mt-2 flex flex-col gap-3">
          <Button type="submit" fullWidth size="lg" loading={saving}>
            Sačuvaj promene
          </Button>
          <Link
            href={SETTINGS_PROFILE}
            className="p-2.5 text-center text-[15px] font-semibold text-muted-foreground"
          >
            Odustani
          </Link>
        </div>

        {savedMessage ? (
          <p className="m-0 text-center font-semibold text-success">{savedMessage}</p>
        ) : null}

        {updateProfile.isError || uploadAvatar.isError ? (
          <p className="m-0 text-center text-sm text-destructive">
            {saveError || 'Greška pri čuvanju. Pokušaj ponovo.'}
          </p>
        ) : null}
      </form>
    </div>
  )
}
