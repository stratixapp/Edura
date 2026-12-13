import {Capacitor} from '@capacitor/core'
import {Browser} from '@capacitor/browser'
import {supabase} from '../lib/supabase'
export const NATIVE_REDIRECT = 'com.edura.learning://auth/callback'
// Read the error Google/Supabase appended to the return URL before the router rewrites it.
const returned = new URLSearchParams(window.location.search.slice(1) + '&' + window.location.hash.slice(1))
let pending = returned.get('error') ? message(returned.get('error')!) : ''
function message(code: string) { return code === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in failed. Please try again.' }
export const takeAuthError = () => pending
function fail(code: string) { pending = message(code); window.dispatchEvent(new CustomEvent('edura-auth-error', {detail: pending})) }
export const clearAuthError = () => { pending = '' }

export async function signInWithGoogle(loginHint?: string) {
  clearAuthError()
  const native = Capacitor.isNativePlatform()
  const {data, error} = await supabase.auth.signInWithOAuth({provider: 'google', options: {
    redirectTo: native ? NATIVE_REDIRECT : window.location.origin + import.meta.env.BASE_URL,
    skipBrowserRedirect: native,
    queryParams: {prompt: 'select_account', ...(loginHint ? {login_hint: loginHint} : {})}}})
  if (error) throw error
  if (native) await Browser.open({url: data.url!})
}

const used = new Set<string>()
/** Handles the Android deep link. Returns false when the URL is not an auth callback. */
export async function handleAuthCallback(url: string) {
  if (!url.startsWith(NATIVE_REDIRECT)) return false
  const u = new URL(url); const q = new URLSearchParams(u.search.slice(1) + '&' + u.hash.slice(1))
  Browser.close().catch(() => {})
  const code = q.get('code')
  if (q.get('error') || !code) fail(q.get('error') ?? 'failed')
  else if (!used.has(code)) { used.add(code); const {error} = await supabase.auth.exchangeCodeForSession(code); if (error) fail('failed') }
  return true
}
