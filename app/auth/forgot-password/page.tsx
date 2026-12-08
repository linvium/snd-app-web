'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/text-field'
import { AuthMethodTabs, type AuthMethod } from '@/components/auth/AuthMethodTabs'
import { PhoneField } from '@/components/auth/PhoneField'
import { useResetPassword } from '@/hooks/auth'
import { validateEmail, validatePhone } from '@/lib/auth'
import { DEFAULT_PHONE_COUNTRY_CODE, normalizePhone } from '@/lib/profiles'

/**
 * Reset by email or by phone - whichever the account was opened with. A phone
 * account has no email address, so without the phone tab it had no way back in.
 */
export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-[200px]" />}>
      <ForgotPasswordForm />
    </Suspense>
  )
}

function ForgotPasswordForm() {
  const searchParams = useSearchParams()
  const resetPassword = useResetPassword()
  // Stay busy after success too: the redirect that follows can take a moment,
  // and the button must not look idle (or be clicked again) in between.
  const isBusy = resetPassword.isPending || resetPassword.isSuccess
  const [method, setMethod] = useState<AuthMethod>(
    searchParams.get('method') === 'phone' ? 'phone' : 'email'
  )
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [countryCode, setCountryCode] = useState(DEFAULT_PHONE_COUNTRY_CODE)
  const [identifierError, setIdentifierError] = useState('')
  const [showErrors, setShowErrors] = useState(false)

  const handleMethodChange = (nextMethod: AuthMethod) => {
    setMethod(nextMethod)
    setIdentifierError('')
    setShowErrors(false)
    resetPassword.reset()
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isBusy) return
    setShowErrors(true)

    const nextError = method === 'phone' ? validatePhone(phone, countryCode) : validateEmail(email)
    setIdentifierError(nextError)
    if (nextError) return

    resetPassword.mutate(
      method === 'phone' ? { phone: normalizePhone(phone, countryCode) } : { email }
    )
  }

  return (
    <div>
      <h1 className="mb-2 text-2xl font-normal tracking-[-0.02em] text-card-foreground">
        Zaboravljena lozinka
      </h1>
      <p className="mb-7 text-[15px] text-muted-foreground">
        {method === 'phone'
          ? 'Unesi broj telefona sa kojim si se registrovao i poslaćemo ti kod SMS-om.'
          : 'Unesi email adresu i poslaćemo ti kod za resetovanje.'}
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <AuthMethodTabs
          value={method}
          onChange={handleMethodChange}
          disabled={isBusy}
        />

        {method === 'phone' ? (
          <PhoneField
            value={phone}
            countryCode={countryCode}
            onCountryCodeChange={(code) => {
              setCountryCode(code)
              if (showErrors || identifierError) setIdentifierError(validatePhone(phone, code))
            }}
            autoFocus
            error={identifierError}
            disabled={isBusy}
            onChange={(next) => {
              setPhone(next)
              if (showErrors || identifierError) setIdentifierError(validatePhone(next, countryCode))
            }}
            onBlur={() => {
              // Leaving an empty field is not a mistake yet - submit says so.
              if (phone.trim() || showErrors) setIdentifierError(validatePhone(phone, countryCode))
            }}
          />
        ) : (
          <TextField
            label="Email"
            type="email"
            name="email"
            autoFocus
            autoComplete="email"
            value={email}
            error={identifierError}
            disabled={isBusy}
            onChange={(e) => {
              setEmail(e.target.value)
              if (showErrors || identifierError) setIdentifierError(validateEmail(e.target.value))
            }}
            onBlur={() => {
              if (email.trim() || showErrors) setIdentifierError(validateEmail(email))
            }}
          />
        )}

        {resetPassword.isError ? (
          <p role="alert" className="m-0 text-[13px] text-destructive">
            {resetErrorMessage(resetPassword.error, method)}
          </p>
        ) : null}

        <Button type="submit" fullWidth loading={isBusy}>
          Pošalji kod
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Seti se lozinke?{' '}
        <Link href="/auth/login" className="font-semibold text-brand-600">
          Prijavi se
        </Link>
      </p>
    </div>
  )
}

function resetErrorMessage(error: unknown, method: AuthMethod): string {
  const status = (error as { status?: number } | null)?.status
  if (status === 429) return 'Previše pokušaja. Sačekaj minut pa pokušaj ponovo.'
  return method === 'phone'
    ? 'Trenutno ne možemo da pošaljemo SMS. Pokušaj ponovo malo kasnije.'
    : 'Trenutno ne možemo da pošaljemo email. Pokušaj ponovo malo kasnije.'
}
