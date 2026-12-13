/** A session is "fresh" if the user signed in (password re-entry) within the last 10 minutes. */
export const MAX_AGE_SECONDS = 600
export const isFreshSignIn = (iat: number, nowSeconds = Math.floor(Date.now() / 1000)) => iat > 0 && nowSeconds - iat <= MAX_AGE_SECONDS && iat <= nowSeconds + 60
export const BUCKETS = ['avatars', 'post-media', 'post-files', 'notes', 'chat-files', 'certificates', 'spark-files'] as const
export const cleanReason = (r: unknown) => (typeof r === 'string' ? r.slice(0, 100) : null)
