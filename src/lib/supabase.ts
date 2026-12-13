import {createClient} from '@supabase/supabase-js'
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/(rest\/v1)?\/*$/, '')
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()
/** False until .env has real values. main.tsx shows a setup screen instead of a blank page. */
export const isConfigured = !!url && !!key && !/YOUR-|your-project/i.test(`${url} ${key}`) && /^https?:\/\//.test(url)
export const supabase = createClient(isConfigured ? url! : 'https://not-configured.invalid', isConfigured ? key! : 'not-configured')
