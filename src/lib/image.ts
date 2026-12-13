export async function resizeWebp(file: File, max = 1600): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Unsupported file. Use JPG, PNG or WebP.')
  if (file.size > 8 * 1024 * 1024) throw new Error('File too large. Max 8 MB.')
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not process this image.')), 'image/webp', 0.85))
}
