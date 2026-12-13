export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
export type Line = { text: string }
export function renderDigest(name: string, lines: Line[], siteUrl: string) {
  const shown = lines.slice(0, 10), more = lines.length - shown.length
  const items = shown.map(l => `<li style="margin:6px 0">${esc(l.text)}</li>`).join('')
  const html = `<div style="font-family:system-ui,Segoe UI,Roboto,sans-serif;max-width:480px;margin:auto;color:#0B1B3A"><p style="font-weight:800;letter-spacing:.14em">EDURA</p><p>Hi ${esc(name)}, here is what you missed:</p><ul style="padding-left:18px">${items}</ul>${more > 0 ? `<p>and ${more} more.</p>` : ''}<p><a href="${esc(siteUrl)}/notifications" style="background:#2563EB;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;display:inline-block">Open EDURA</a></p><p style="color:#5B677F;font-size:12px">You get this because email notifications are on. Turn them off in Settings: ${esc(siteUrl)}/settings</p></div>`
  const text = `Hi ${name}, here is what you missed:\n\n${shown.map(l => `- ${l.text}`).join('\n')}${more > 0 ? `\nand ${more} more.` : ''}\n\nOpen EDURA: ${siteUrl}/notifications\nTurn off email notifications: ${siteUrl}/settings`
  return { subject: `You have ${lines.length} new ${lines.length === 1 ? 'notification' : 'notifications'} on EDURA`, html, text }
}
