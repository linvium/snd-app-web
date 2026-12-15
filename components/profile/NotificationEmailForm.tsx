'use client'

import { useState } from 'react'

import OtpInput from '@/components/auth/OtpInput'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/text-field'
import { useRequestEmailChange, useVerifyEmailChange } from '@/hooks/auth'
import {
  EMAIL_CODE_LENGTH,
  emailChangeErrorMessage,
  normalizeEmail,
  validateEmail,
  validateEmailCode,
} from '@/lib/auth'

export const NOTIFICATION_EMAIL_HINT =
  'Na ovaj mejl šaljemo obaveštenja o zahtevima, porukama i rezervacijama. Ne prikazuje se drugim korisnicima.'

/**
 * Two steps: address → 6-digit code. Used on onboarding (phone sign-ups) and in
 * profile settings. Not a <form> on purpose: settings already renders one, and
 * nested forms are invalid HTML.
 */
export function NotificationEmailForm({
  onDone,
  onSkip,
  skipLabel = 'Preskoči',
}: {
  onDone?: (email: string) => void
  onSkip?: () => void
  skipLabel?: string
}) {
  const requestCode = useRequestEmailChange()
  const verifyCode = useVerifyEmailChange()

  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState<string | null>(null)

  const busy = requestCode.isPending || verifyCode.isPending

  const send = () => {
    if (busy) return
    const problem = validateEmail(email)
    if (problem) {
      setError(problem)
      return
    }
    const address = normalizeEmail(email)
    setError('')
    requestCode.mutate(address, {
      onSuccess: () => {
        setSentTo(address)
        setCode('')
      },
      onError: (e) => setError(emailChangeErrorMessage(e)),
    })
  }

  const confirm = (token: string = code) => {
    if (busy || !sentTo) return
    const problem = validateEmailCode(token)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    verifyCode.mutate(
      { email: sentTo, token },
      {
        onSuccess: () => {
          setDone(sentTo)
          onDone?.(sentTo)
        },
        onError: (e) => setError(emailChangeErrorMessage(e)),
      }
    )
  }

  const onEnter = (action: () => void) => (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      action()
    }
  }

  if (done) {
    return (
      <p className="m-0 text-[15px] text-card-foreground" role="status" data-testid="notification-email-done">
        Mejl <strong>{done}</strong> je potvrđen. Obaveštenja stižu na njega.
      </p>
    )
  }

  if (!sentTo) {
    return (
      <div className="flex flex-col gap-3" data-testid="notification-email-form">
        <TextField
          label="Mejl (opciono)"
          name="notification_email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          error={error}
          helperText={NOTIFICATION_EMAIL_HINT}
          disabled={busy}
          onChange={(e) => {
            setEmail(e.target.value)
            if (error) setError('')
          }}
          onKeyDown={onEnter(send)}
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={send} loading={requestCode.isPending} disabled={busy}>
            Pošalji kod
          </Button>
          {onSkip ? (
            <Button type="button" variant="ghost" onClick={onSkip} disabled={busy}>
              {skipLabel}
            </Button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3" data-testid="notification-email-code">
      <p className="m-0 text-[15px] text-muted-foreground">
        Poslali smo kod na <strong className="text-card-foreground">{sentTo}</strong>.
      </p>
      <div className="flex flex-col gap-2">
        <span className="text-[15px] font-medium text-card-foreground">Kod iz mejla</span>
        <OtpInput
          className="justify-start"
          value={code}
          error={!!error}
          disabled={busy}
          onChange={(next) => {
            setCode(next)
            if (error) setError('')
            // Same as /auth/verify: the sixth digit submits on its own.
            if (next.length === EMAIL_CODE_LENGTH && next !== code) confirm(next)
          }}
        />
        {error ? (
          <p role="alert" className="m-0 text-[13px] text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" onClick={() => confirm()} loading={verifyCode.isPending} disabled={busy}>
          Potvrdi
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setSentTo(null)
            setCode('')
            setError('')
          }}
        >
          Promeni mejl
        </Button>
      </div>
    </div>
  )
}
