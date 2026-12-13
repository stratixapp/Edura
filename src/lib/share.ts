import {Capacitor} from '@capacitor/core'
import {Share} from '@capacitor/share'
/** Native share sheet in the Android app, Web Share on supporting browsers, otherwise copies the link. Returns what happened. */
export async function shareLink(o: {title: string; url: string}): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Capacitor.isNativePlatform()) { await Share.share({title: o.title, url: o.url, dialogTitle: 'Share'}); return 'shared' }
    if (navigator.share) { await navigator.share({title: o.title, url: o.url}); return 'shared' }
    await navigator.clipboard.writeText(o.url); return 'copied'
  } catch (e) { return e instanceof DOMException && e.name === 'AbortError' ? 'shared' : 'failed' }
}
