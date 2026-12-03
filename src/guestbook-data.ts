import type { SupabaseClient } from '@supabase/supabase-js'

export type GuestbookEntry = { id: string; name: string; message: string; created_at: string }
export type GuestbookDraft = Pick<GuestbookEntry, 'id' | 'name' | 'message'>
export type GuestbookDatabase = {
  public: {
    Tables: {
      guestbook_entries: {
        Row: GuestbookEntry
        Insert: GuestbookDraft
        Update: never
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export const guestbookPageSize = 24
const columns = 'id,name,message,created_at'
type Client = SupabaseClient<GuestbookDatabase>

// A hung request must not leave the form or loading button disabled forever.
async function withTimeout<T>(request: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try { return await request(controller.signal) } finally { clearTimeout(timer) }
}

export async function fetchGuestbookPage(client: Client, cursor?: GuestbookEntry) {
  const { data, error } = await withTimeout(signal => {
    let query = client.from('guestbook_entries').select(columns)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(guestbookPageSize)
    if (cursor) {
      // Server timestamps and UUIDs only; never interpolate visitor input into filters.
      query = query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`)
    }
    return query.abortSignal(signal)
  })
  if (error) throw error
  return data ?? []
}

export async function saveGuestbookEntry(client: Client, draft: GuestbookDraft) {
  const result = await withTimeout(signal => client.from('guestbook_entries').insert(draft)
    .select(columns).abortSignal(signal).single())
  if (!result.error) return result.data
  if (result.error.code === '23505') {
    // Retrying after a lost response uses the same UUID, avoiding duplicate notes.
    const existing = await withTimeout(signal => client.from('guestbook_entries').select(columns)
      .eq('id', draft.id).abortSignal(signal).single())
    if (existing.error) throw existing.error
    return existing.data
  }
  throw result.error
}

export function validateGuestbookInput(name: string, message: string) {
  if (!name.trim() || !message.trim()) return '이름과 하고 싶은 말을 모두 입력해 주세요.'
  if (name.trim().length > 30) return '이름은 30자 이내로 입력해 주세요.'
  if (message.trim().length > 500) return '하고 싶은 말은 500자 이내로 입력해 주세요.'
  return null
}

export function sortGuestbookEntries(entries: Iterable<GuestbookEntry>) {
  return Array.from(entries).sort((a, b) => {
    const byDate = Date.parse(b.created_at) - Date.parse(a.created_at)
    // PostgreSQL timestamps can differ within one millisecond.
    const fraction = (value: string) => value.match(/\.(\d+)/)?.[1].padEnd(6, '0') ?? '000000'
    const byFraction = Number(fraction(b.created_at)) - Number(fraction(a.created_at))
    return byDate || byFraction || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)
  })
}
