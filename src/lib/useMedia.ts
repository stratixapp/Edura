import {useEffect, useState} from 'react'
export function useMedia(query: string) {
  const [m, setM] = useState(() => window.matchMedia(query).matches)
  useEffect(() => { const q = window.matchMedia(query); const h = () => setM(q.matches); q.addEventListener('change', h); h(); return () => q.removeEventListener('change', h) }, [query])
  return m
}
