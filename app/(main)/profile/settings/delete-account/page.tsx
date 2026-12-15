'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangleIcon, CircleAlertIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { PageLoading } from '@/components/ui/page-loading'
import { TextField } from '@/components/ui/text-field'
import { useAccountDeletionPreview, useDeleteAccount } from '@/hooks/user'
import {
  DELETE_CONFIRM_WORD,
  MANAGER_SETTINGS,
  blockedReason,
  deletionErrorMessage,
  deletionWarnings,
  isDeleteConfirmed,
} from '@/lib/profiles'
import { ApiError } from '@/lib/search'

export default function DeleteAccountPage() {
  const preview = useAccountDeletionPreview()
  const deleteAccount = useDeleteAccount()
  const [confirmText, setConfirmText] = useState('')
  const [error, setError] = useState('')

  if (preview.isLoading) return <PageLoading />

  if (preview.isError || !preview.data) {
    return (
      <p className="m-0 text-sm text-destructive" role="alert">
        Nismo uspeli da proverimo nalog. Osveži stranicu i pokušaj ponovo.
      </p>
    )
  }

  const data = preview.data
  const blocked = blockedReason(data)
  const warnings = deletionWarnings(data)
  // The warnings (credits, listings) sit right above the field and the
  // button reads "Razumem, obriši nalog" when there is something to lose.
  const confirmed = isDeleteConfirmed(confirmText)
  const busy = deleteAccount.isPending || deleteAccount.isSuccess

  const submit = () => {
    if (!confirmed || busy || blocked) return
    setError('')
    deleteAccount.mutate(undefined, {
      onSuccess: () => {
        // Full reload: every cached query and the session belong to an account
        // that no longer exists.
        window.location.assign('/?nalog=obrisan')
      },
      onError: (e) => {
        setError(e instanceof ApiError ? e.message : deletionErrorMessage(undefined))
        void preview.refetch()
      },
    })
  }

  return (
    <div className="flex flex-col gap-5" data-testid="delete-account">
      <div>
        <h1 className="m-0 mb-2 hidden text-[22px] font-normal text-foreground lg:block">Obriši nalog</h1>
        <p className="m-0 text-[15px] leading-normal text-muted-foreground">
          Posle brisanja više ne možeš da se prijaviš, tvoj profil i oglasi se ne vide drugima i ne
          dobijaš obaveštenja. Ocene i poruke ostaju drugoj strani, uz oznaku „Bivši korisnik“.
          Brisanje se ne može poništiti.
        </p>
      </div>

      {blocked ? (
        <div
          className="flex items-start gap-3 rounded-xl border border-border bg-card p-4"
          role="alert"
          data-testid="delete-account-blocked"
        >
          <CircleAlertIcon className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <div className="flex flex-col gap-2">
            <p className="m-0 text-[15px] text-card-foreground">{blocked}</p>
            <Link href="/profile/rentals" className="text-[15px] font-semibold text-brand-600">
              Pogledaj rezervacije
            </Link>
          </div>
        </div>
      ) : (
        <>
          {warnings.length > 0 ? (
            <div
              className="flex items-start gap-3 rounded-xl border border-border bg-card p-4"
              data-testid="delete-account-warnings"
            >
              <AlertTriangleIcon className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {warnings.map((warning) => (
                  <li key={warning} className="text-[15px] text-card-foreground">
                    {warning}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <TextField
              label={`Da potvrdiš, upiši ${DELETE_CONFIRM_WORD}`}
              name="confirm_delete"
              autoComplete="off"
              value={confirmText}
              disabled={busy}
              onChange={(e) => {
                setConfirmText(e.target.value)
                if (error) setError('')
              }}
            />

            {error ? (
              <p className="m-0 text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              variant="destructive"
              fullWidth
              size="lg"
              loading={busy}
              disabled={!confirmed || busy}
            >
              {warnings.length > 0 ? 'Razumem, obriši nalog' : 'Obriši nalog'}
            </Button>
            <Link
              href={MANAGER_SETTINGS}
              className="p-2.5 text-center text-[15px] font-semibold text-muted-foreground"
            >
              Odustani
            </Link>
          </form>
        </>
      )}
    </div>
  )
}
