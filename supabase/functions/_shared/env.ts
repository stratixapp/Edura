export class ConfigError extends Error {
  constructor(public key: string) { super(`Missing secret ${key}`) }
}
export const optional = (k: string): string | undefined => Deno.env.get(k) || undefined
export function required(k: string): string {
  const v = Deno.env.get(k)
  if (!v) throw new ConfigError(k)
  return v
}
