const KEY = 'edura.wall'
export const PRESETS: Record<string, string> = {
  Aurora: 'linear-gradient(160deg,#c7d2fe,#fbcfe8 50%,#a7f3d0)',
  Sunset: 'linear-gradient(165deg,#fde68a,#fdba74 45%,#f9a8d4)',
  Midnight: 'linear-gradient(165deg,#1e1b4b,#0b1b3a 55%,#134e4a)'
}
export const savedWall = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
export function applyWall(v = savedWall()) {
  const r = document.documentElement; const css = v.startsWith('data:image/') ? `url("${v}")` : PRESETS[v]
  if (css) { r.style.setProperty('--wall', css); r.dataset.wall = '1' } else { r.style.removeProperty('--wall'); delete r.dataset.wall }
}
export function setWall(v: string) { localStorage.setItem(KEY, v); applyWall(v) }
/** Centre-crops any photo to 1080x2400 and compresses it so it fits in device storage. */
export async function wallFromFile(f: File) {
  const img = await createImageBitmap(f); const c = document.createElement('canvas'); c.width = 1080; c.height = 2400
  const k = Math.max(1080 / img.width, 2400 / img.height)
  c.getContext('2d')!.drawImage(img, (1080 - img.width * k) / 2, (2400 - img.height * k) / 2, img.width * k, img.height * k)
  setWall(c.toDataURL('image/jpeg', 0.78))
}
