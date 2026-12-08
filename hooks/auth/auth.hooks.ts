'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { authService } from '@/lib/auth'
import { userQueryKeys } from '@/lib/user'
import type {
  SignUpInput,
  SignInInput,
  VerifyOtpInput,
  ResetPasswordInput,
  UpdatePasswordInput,
  ResendOtpInput,
} from '@/types'

export function useSignUp() {
  const router = useRouter()

  return useMutation({
    mutationFn: (input: SignUpInput) => authService.signUp(input),
    onSuccess: (_data, variables) => {
      // session is null when Confirm email/phone = ON → user must enter OTP
      const identifier =
        variables.method === 'phone' ? variables.phone : variables.email.trim().toLowerCase()
      router.push(
        `/auth/verify?identifier=${encodeURIComponent(identifier)}&channel=${variables.method}&type=register`
      )
    },
  })
}

export function useSignIn() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: SignInInput) => authService.signIn(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userQueryKeys.all })
    },
  })
}

export function useSignOut() {
  const queryClient = useQueryClient()
  const router = useRouter()

  return useMutation({
    mutationFn: () => authService.signOut(),
    onSuccess: () => {
      queryClient.clear()
      router.push('/')
      router.refresh()
    },
  })
}

export function useVerifyOtp() {
  const queryClient = useQueryClient()
  const router = useRouter()

  return useMutation({
    mutationFn: (input: VerifyOtpInput) => authService.verifyOtp(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userQueryKeys.all })

      const flowType = new URLSearchParams(window.location.search).get('type')
      if (flowType === 'register') {
        router.push('/auth/welcome')
      } else if (flowType === 'reset') {
        router.push('/auth/new-password')
      } else {
        router.push('/')
      }
      router.refresh()
    },
  })
}

export function useResetPassword() {
  const router = useRouter()

  return useMutation({
    mutationFn: (input: ResetPasswordInput) => authService.resetPassword(input),
    onSuccess: (_data, variables) => {
      const [identifier, channel] = variables.phone
        ? [variables.phone, 'phone']
        : [(variables.email ?? '').trim().toLowerCase(), 'email']
      router.push(
        `/auth/verify?identifier=${encodeURIComponent(identifier)}&channel=${channel}&type=reset`
      )
    },
    // No redirect on error: "user not found" is already swallowed in the
    // service (no enumeration), so anything that reaches here means no email
    // went out - rate limit or a broken SMTP setup. Sending the user on to
    // type a code that never arrives is what made reset look broken.
  })
}

export function useUpdatePassword() {
  const router = useRouter()

  return useMutation({
    mutationFn: (input: UpdatePasswordInput) => authService.updatePassword(input),
    onSuccess: () => {
      router.push('/')
      router.refresh()
    },
  })
}

export function useResendOtp() {
  return useMutation({
    mutationFn: (input: ResendOtpInput) => authService.resendOtp(input),
  })
}

export function useRequestEmailChange() {
  return useMutation({
    mutationFn: (email: string) => authService.requestEmailChange(email),
  })
}

export function useVerifyEmailChange() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ email, token }: { email: string; token: string }) =>
      authService.verifyEmailChange(email, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userQueryKeys.all })
    },
  })
}
