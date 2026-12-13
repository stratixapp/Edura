import {createContext, useCallback, useContext, useEffect, useState, ReactNode} from 'react'
import {supabase} from '../lib/supabase'
import {useAuth} from '../auth/AuthProvider'
import type {Profile} from './types'
type Ctx = {profile: Profile | null; loading: boolean; error: boolean; refresh: () => Promise<void>; update: (p: Partial<Profile>) => Promise<string | null>}
const C = createContext<Ctx>(null!)
export const useProfile = () => useContext(C)
export function ProfileProvider({children}: {children: ReactNode}) {
  const {session} = useAuth(); const uid = session?.user.id
  const [owner, setOwner] = useState<string>(); const [profile, setProfile] = useState<Profile | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(false)
  const refresh = useCallback(async () => {
    if (!uid) { setProfile(null); setLoading(false); return }
    setError(false)
    const {data, error} = await supabase.from('profiles').select('*').eq('id', uid).single()
    setProfile(error ? null : (data as Profile)); setError(!!error); setLoading(false); setOwner(uid)
  }, [uid])
  useEffect(() => { refresh() }, [refresh])
  const update = async (patch: Partial<Profile>) => {
    if (!uid) return 'Not signed in'
    const {data, error} = await supabase.from('profiles').update(patch).eq('id', uid).select().single()
    if (error) return error.message
    setProfile(data as Profile); return null
  }
  return <C.Provider value={{profile, loading: loading || owner !== uid, error, refresh, update}}>{children}</C.Provider>
}
