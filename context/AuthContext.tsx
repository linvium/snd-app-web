'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { authService } from '@/lib/auth'
import type { User, Session } from '@supabase/supabase-js'

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
})

/**
 * Session presence for UI (header, route gates).
 * Auth mutations go through hooks/auth — not this context.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setLoading(false)
      return
    }

    authService.getSession().then(async (nextSession) => {
      // getSession() only reads the cookie. A session revoked on the server
      // (deleted or banned account) would otherwise look signed in forever.
      const alive = nextSession ? await authService.validateSession() : false
      const session = alive ? nextSession : null
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = authService.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{ user, session, loading }}>{children}</AuthContext.Provider>
  )
}

export const useAuthSession = () => useContext(AuthContext)

/** @deprecated Prefer useAuthSession */
export const useAuth = () => useContext(AuthContext)
