import {supabase} from './supabase'
const OK = ['image/jpeg', 'image/png', 'image/webp']
async function squareWebp(file: File, size = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file); const s = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas'); c.width = c.height = size
  c.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size)
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not process this image.')), 'image/webp', 0.9))
}
export async function uploadAvatar(uid: string, file: File): Promise<string> {
  if (!OK.includes(file.type)) throw new Error('Unsupported file. Use JPG, PNG or WebP.')
  if (file.size > 5 * 1024 * 1024) throw new Error('File too large. Max 5 MB.')
  const path = `${uid}/avatar.webp`
  const {error} = await supabase.storage.from('avatars').upload(path, await squareWebp(file), {upsert: true, contentType: 'image/webp', cacheControl: '3600'})
  if (error) throw new Error('Upload failed. Check your connection and try again.')
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl + `?v=${Date.now()}`
}
export async function removeAvatar(uid: string) {
  const {error} = await supabase.storage.from('avatars').remove([`${uid}/avatar.webp`]); if (error) throw error
}
