import { signHS256 } from '../_shared/jwt.ts'
export const roomFor = (groupId: string) => `edura-group-${groupId}`
/** LiveKit access token. Suspended users may listen but not speak. */
export async function livekitToken(o: { apiKey: string; apiSecret: string; userId: string; name: string; groupId: string; canSpeak: boolean; now?: number; ttl?: number }) {
  const now = o.now ?? Math.floor(Date.now() / 1000)
  return await signHS256({
    iss: o.apiKey, sub: o.userId, name: o.name, nbf: now - 10, exp: now + (o.ttl ?? 3600),
    video: { room: roomFor(o.groupId), roomJoin: true, canPublish: o.canSpeak, canSubscribe: true, canPublishData: o.canSpeak, canUpdateOwnMetadata: true },
  }, o.apiSecret)
}
