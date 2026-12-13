import {useEffect, useRef, useState} from 'react'
export function VoiceRecorder({onDone, disabled, max = 120}: {max?: number; onDone: (b: Blob, mime: string, ext: string, secs: number) => void; disabled?: boolean}) {
  const [rec, setRec] = useState(false); const [secs, setSecs] = useState(0); const [er, setEr] = useState('')
  const mr = useRef<MediaRecorder | null>(null); const chunks = useRef<Blob[]>([]); const timer = useRef<number>(); const cancelled = useRef(false); const secsRef = useRef(0); const stream = useRef<MediaStream | null>(null)
  useEffect(() => () => { clearInterval(timer.current); cancelled.current = true; if (mr.current?.state === 'recording') mr.current.stop(); stream.current?.getTracks().forEach(t => t.stop()) }, [])
  async function start() {
    setEr('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setEr('Voice messages are not supported in this browser.')
    try {
      const s = await navigator.mediaDevices.getUserMedia({audio: true}); stream.current = s
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t))
      const r = new MediaRecorder(s, type ? {mimeType: type} : undefined); mr.current = r; chunks.current = []; cancelled.current = false
      r.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = () => {
        s.getTracks().forEach(t => t.stop()); clearInterval(timer.current); setRec(false); if (cancelled.current) return
        const base = (r.mimeType || type || 'audio/webm').split(';')[0]; const ext = base === 'audio/mp4' ? 'm4a' : base === 'audio/ogg' ? 'ogg' : 'webm'
        const blob = new Blob(chunks.current, {type: base}); if (blob.size > 0) onDone(blob, base, ext, secsRef.current)
      }
      r.start(); setRec(true); setSecs(0); secsRef.current = 0
      timer.current = window.setInterval(() => { secsRef.current += 1; setSecs(secsRef.current); if (secsRef.current >= max) r.stop() }, 1000)
    } catch { setEr('Microphone access was blocked.') }
  }
  const stop = (cancel: boolean) => { cancelled.current = cancel; mr.current?.stop() }
  if (rec) return <div className="row" role="status"><span className="err">● {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span><button type="button" className="btn o sm" onClick={() => stop(true)}>Cancel</button><button type="button" className="btn sm" onClick={() => stop(false)}>Send</button></div>
  return <><button type="button" className="btn o sm" disabled={disabled} onClick={start} aria-label="Record a voice message">Voice</button>{er && <span className="err small" role="alert">{er}</span>}</>
}
