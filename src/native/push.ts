import {Capacitor} from '@capacitor/core'
import {PushNotifications} from '@capacitor/push-notifications'
import {supabase} from '../lib/supabase'
let current: string | null = null
/** Registers this phone for push notifications (Android app only; the website does nothing here). */
export async function registerPush(openPath: (path: string) => void): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    let perm = await PushNotifications.checkPermissions()
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PushNotifications.requestPermissions()
    if (perm.receive !== 'granted') return
    await PushNotifications.removeAllListeners()
    await PushNotifications.createChannel({id: 'edura', name: 'EDURA', description: 'Messages and activity', importance: 4})
    await PushNotifications.addListener('registration', async t => { current = t.value; await supabase.rpc('register_device', {p_token: t.value, p_platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android'}) })
    await PushNotifications.addListener('pushNotificationActionPerformed', a => { const p = a.notification.data?.path; if (typeof p === 'string' && p.startsWith('/')) openPath(p) })
    await PushNotifications.register()
  } catch (e) { console.warn('push registration failed', e) }
}
/** Call before signing out so this phone stops receiving the previous user's notifications. */
export async function unregisterPush(): Promise<void> {
  if (!current) return
  try { await supabase.rpc('unregister_device', {p_token: current}) } finally { current = null }
}
