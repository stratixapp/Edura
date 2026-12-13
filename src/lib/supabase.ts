import {Capacitor} from '@capacitor/core'
import {createClient} from '@supabase/supabase-js'
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/(rest\/v1)?\/*$/, '')
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()
/** False until .env has real values. main.tsx shows a setup screen instead of a blank page. */
export const isConfigured = !!url && !!key && !/YOUR-|your-project/i.test(`${url} ${key}`) && /^https?:\/\//.test(url)
export const supabase = createClient(isConfigured ? url! : 'https://not-configured.invalid', isConfigured ? key! : 'not-configured',
  // Android receives a one-time code on a deep link, which needs PKCE. The web keeps the previous flow.
  Capacitor.isNativePlatform() ? {auth: {flowType: 'pkce'}} : undefined)
/** Password reset links open in a normal browser, so they must not depend on a PKCE verifier stored in the app. */
export const recoveryClient = () => Capacitor.isNativePlatform() && isConfigured ? createClient(url!, key!, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'edura.recovery'}}) : supabase
