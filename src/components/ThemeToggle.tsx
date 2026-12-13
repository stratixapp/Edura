import {THEMES, useTheme} from '../lib/theme'
/** One button that cycles Sand, White, Dark. */
export function ThemeToggle({className = ''}: {className?: string}) {
  const [t, set] = useTheme(); const i = THEMES.findIndex(x => x.id === t); const next = THEMES[(i + 1) % THEMES.length]
  return <button type="button" className={`theme-btn ${className}`} onClick={() => set(next.id)} aria-label={`Theme: ${THEMES[i].label}. Switch to ${next.label}`} title={`Theme: ${THEMES[i].label}`}>
    <span className="sw" style={{background: THEMES[i].swatch}}/><span className="tl">{THEMES[i].label}</span></button>
}
/** Full chooser for Settings. */
export function ThemePicker() {
  const [t, set] = useTheme()
  return <div className="theme-pick" role="radiogroup" aria-label="Theme">{THEMES.map(x => <button key={x.id} type="button" role="radio" aria-checked={t === x.id} onClick={() => set(x.id)}><span className="sw" style={{background: x.swatch}}/>{x.label}</button>)}</div>
}
