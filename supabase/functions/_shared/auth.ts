import { createClient, SupabaseClient, User } from 'npm:@supabase/supabase-js@2'
import { required } from './env.ts'
import { decodePayload } from './jwt.ts'
import { HttpError } from './http.ts'
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
export const adminClient = (): SupabaseClient => createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), opts)
export type Caller = { user: User; jwt: string; iat: number; aal: string; client: SupabaseClient }
/** Verifies the caller's JWT with Supabase Auth and returns a client that acts as that user (RLS applies). */
export async function requireUser(req: Request): Promise<Caller> {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) throw new HttpError(401, 'unauthorized')
  const client = createClient(required('SUPABASE_URL'), required('SUPABASE_ANON_KEY'), { ...opts, global: { headers: { Authorization: `Bearer ${jwt}` } } })
  const { data, error } = await client.auth.getUser(jwt)
  if (error || !data.user) throw new HttpError(401, 'unauthorized')
  const claims = decodePayload<{ iat?: number; aal?: string }>(jwt)
  return { user: data.user, jwt, iat: claims.iat ?? 0, aal: claims.aal ?? 'aal1', client }
}
export function timingSafeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}
/** For functions called by the database (pg_net) rather than by a signed-in user. */
export function requireWebhookSecret(req: Request) {
  const secret = required('WEBHOOK_SECRET')
  if (!timingSafeEqual(req.headers.get('x-webhook-secret') ?? '', secret)) throw new HttpError(401, 'unauthorized')
}
