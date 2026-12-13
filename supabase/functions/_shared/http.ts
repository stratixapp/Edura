import { ConfigError, optional } from './env.ts'
export class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string) { super(message ?? code) }
}
const LOCAL = ['capacitor://localhost', 'https://localhost', 'http://localhost', 'http://localhost:5173']
/** Origins allowed to call the browser-facing functions. Set ALLOWED_ORIGINS (comma separated) in production. */
export function allowedOrigins(): string[] {
  const list = optional('ALLOWED_ORIGINS')
  if (list) return list.split(',').map(s => s.trim()).filter(Boolean)
  const site = optional('SITE_URL')
  return site ? [new URL(site).origin, ...LOCAL] : LOCAL
}
export function corsHeaders(origin: string | null, origins = allowedOrigins()): Record<string, string> {
  const h: Record<string, string> = { 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400' }
  if (origin && origins.includes(origin)) h['Access-Control-Allow-Origin'] = origin
  return h
}
export const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } })
export async function readJson<T>(req: Request, maxBytes = 16_384): Promise<T> {
  const text = await req.text()
  if (text.length > maxBytes) throw new HttpError(413, 'payload_too_large')
  try { return JSON.parse(text || '{}') as T } catch { throw new HttpError(400, 'invalid_json') }
}
/** Wraps a handler: CORS, POST-only, structured errors, and no stack traces leaking to clients. */
export function serve(name: string, fn: (req: Request) => Promise<unknown>): (req: Request) => Promise<Response> {
  return async (req) => {
    const cors = corsHeaders(req.headers.get('origin'))
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    const id = crypto.randomUUID().slice(0, 8)
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed')
      return json(200, await fn(req), cors)
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: { code: e.code, message: e.message } }, cors)
      if (e instanceof ConfigError) { console.error(`[${name}:${id}] not configured: ${e.key}`); return json(503, { error: { code: 'not_configured', message: 'This feature is not configured on the server yet.' } }, cors) }
      console.error(`[${name}:${id}]`, e)
      return json(500, { error: { code: 'internal', message: `Something went wrong (ref ${id}).` } }, cors)
    }
  }
}
