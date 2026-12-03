import { createClient } from '@supabase/supabase-js'
import type { GuestbookDatabase } from './guestbook-data.ts'

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

function isPublicKey(value: string) {
  if (value.startsWith('sb_publishable_')) return true
  // Accept only the anon role when an older project uses a legacy JWT key.
  try {
    const payload = value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).role === 'anon'
  } catch { return false }
}

function configurationError() {
  if (!url || !key || url.includes('YOUR_PROJECT_REF') || key.includes('REPLACE_WITH')) return '방명록 연결을 준비하고 있어요. 잠시 후 다시 방문해 주세요.'
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) throw Error()
  } catch { return '방명록 연결 주소를 확인하고 있어요. 잠시 후 다시 방문해 주세요.' }
  if (!isPublicKey(key)) return '방명록 연결 설정을 확인하고 있어요. 잠시 후 다시 방문해 주세요.'
  return null
}

export const guestbookConfigurationError = configurationError()
export const guestbookClient = guestbookConfigurationError ? null : createClient<GuestbookDatabase>(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})
