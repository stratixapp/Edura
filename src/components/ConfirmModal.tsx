import {ReactNode, useEffect, useRef} from 'react'
export function Modal({title, onClose, children}: {title: string; onClose: () => void; children: ReactNode}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', h); ref.current?.focus(); return () => window.removeEventListener('keydown', h) }, [onClose])
  return <div className="mback" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><div className="msheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}><h2 className="h2" style={{marginTop: 0}}>{title}</h2>{children}</div></div>
}
export function ConfirmModal({title, body, confirm, destructive, busy, onConfirm, onCancel}: {title: string; body: string; confirm: string; destructive?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void}) {
  return <Modal title={title} onClose={onCancel}><p className="mut">{body}</p><div className="row"><button className="btn o" onClick={onCancel}>Cancel</button><button className={destructive ? 'btn d' : 'btn'} disabled={busy} onClick={onConfirm}>{busy ? 'Please wait…' : confirm}</button></div></Modal>
}
