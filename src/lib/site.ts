// Public web address of the app. Needed because inside the Android app location.origin is https://localhost.
const configured = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, '')
export const SITE = configured || window.location.origin + import.meta.env.BASE_URL.replace(/\/$/, '')
