import {createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode} from 'react'
import type {Session} from '@supabase/supabase-js'
import {supabase} from '../lib/supabase'
type Ctx = {session: Session | null; loading: boolean; needsMfa: boolean; mfaReady: boolean; refreshMfa: () => Promise<void>}
const C = createContext<Ctx>({session: null, loading: true, needsMfa: false, mfaReady: false, refreshMfa: async () => {}})
export const useAuth = () => useContext(C)
async function needsSecondFactor() {
  const {data, error} = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return !error && !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
}
export function AuthProvider({children}: {children: ReactNode}) {
  const [session, setSession] = useState<Session | null>(null); const [loading, setLoading] = useState(true); const [needsMfa, setNeedsMfa] = useState(false); const [mfaReady, setMfaReady] = useState(false)
  const had = useRef(false)
  const refreshMfa = useCallback(async () => { setNeedsMfa(await needsSecondFactor()) }, [])
  useEffect(() => {
    let live = true
    supabase.auth.getSession().then(async ({data}) => {
      if (!live) return; setSession(data.session); had.current = !!data.session
      if (data.session) await refreshMfa(); if (!live) return; setMfaReady(true); setLoading(false)
    })
    const {data: sub} = supabase.auth.onAuthStateChange((e, s) => {
      if (!s) { had.current = false; setSession(null); setNeedsMfa(false); setMfaReady(true); return }
      setSession(s); if (!had.current) { had.current = true; setMfaReady(false) }
      if (e !== 'TOKEN_REFRESHED') setTimeout(() => { refreshMfa().finally(() => setMfaReady(true)) }, 0) // never await Supabase calls inside this callback
    })
    return () => { live = false; sub.subscription.unsubscribe() }
  }, [refreshMfa])
  return <C.Provider value={{session, loading, needsMfa, mfaReady, refreshMfa}}>{children}</C.Provider>
}
