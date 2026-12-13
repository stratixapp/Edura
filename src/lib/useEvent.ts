import {useEffect, useRef} from 'react'
export const emit = (name: string, detail?: unknown) => window.dispatchEvent(new CustomEvent(name, {detail}))
export function useEvent(name: string, fn: (detail: any) => void) {
  const ref = useRef(fn); ref.current = fn
  useEffect(() => { const h = (e: Event) => ref.current((e as CustomEvent).detail); window.addEventListener(name, h); return () => window.removeEventListener(name, h) }, [name])
}
