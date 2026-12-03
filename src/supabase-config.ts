// The SDK adds /rest/v1 and /realtime/v1 itself. Accept a copied REST API
// base URL too, without producing duplicated service paths.
export function normalizeSupabaseProjectUrl(value: string): string | null {
  try {
    const parsed = new URL(value.trim())
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) return null
    const path = parsed.pathname.replace(/\/+$/, '').replace(/\/rest\/v1$/, '')
    return parsed.origin + path
  } catch { return null }
}
