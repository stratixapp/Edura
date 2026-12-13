import {useEffect, useState} from 'react'
export type Theme = 'sand' | 'white' | 'dark'
export const THEMES: {id: Theme; label: string; swatch: string}[] = [{id: 'white', label: 'White', swatch: '#FFFFFF'}, {id: 'sand', label: 'Sand', swatch: '#F2E8D5'}, {id: 'dark', label: 'Dark', swatch: '#0A1224'}]
export function currentTheme(): Theme { const t = document.documentElement.getAttribute('data-theme'); return t === 'sand' || t === 'dark' ? t : 'white' }
export function setTheme(t: Theme) {
  document.documentElement.setAttribute('data-theme', t)
  try { localStorage.setItem('edura.theme2', t) } catch { /* private mode: the choice lasts for this visit */ }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEMES.find(x => x.id === t)!.swatch)
  window.dispatchEvent(new CustomEvent('edura-theme', {detail: t}))
}
export function useTheme() {
  const [t, setT] = useState<Theme>(currentTheme)
  useEffect(() => { const h = () => setT(currentTheme()); window.addEventListener('edura-theme', h); return () => window.removeEventListener('edura-theme', h) }, [])
  return [t, setTheme] as const
}
