import {useEffect, useState} from 'react'
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState(false); const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true; setData(null); setError(false)
    fn().then(d => { if (live) setData(d) }).catch(() => { if (live) setError(true) })
    return () => { live = false }
  }, [...deps, tick]) // eslint-disable-line
  return {data, error, reload: () => setTick(t => t + 1)}
}
