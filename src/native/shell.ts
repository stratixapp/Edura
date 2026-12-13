import {Capacitor} from '@capacitor/core'
import {App} from '@capacitor/app'
import {SplashScreen} from '@capacitor/splash-screen'
import {SITE} from '../lib/site'
/** Android back button, deep links and splash screen. Returns a cleanup function. */
export async function initNative(navigate: (to: string) => void): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) return () => {}
  const handles = [
    await App.addListener('backButton', ({canGoBack}) => { if (canGoBack) window.history.back(); else App.exitApp() }),
    await App.addListener('appUrlOpen', ({url}) => { try { const u = new URL(url); if (u.origin === new URL(SITE).origin) navigate(u.pathname + u.search) } catch { /* ignore malformed links */ } })]
  SplashScreen.hide().catch(() => {})
  return () => handles.forEach(h => h.remove())
}
