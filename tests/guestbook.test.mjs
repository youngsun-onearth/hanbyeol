import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { fetchGuestbookPage, guestbookPageSize, saveGuestbookEntry, sortGuestbookEntries, validateGuestbookInput } from '../src/guestbook-data.ts'

function clientWithFetch(fetch) {
  return createClient('https://guestbook-test.supabase.co', 'sb_publishable_test_only', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch },
  })
}
function json(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
}
const draft = { id: '00000000-0000-4000-8000-000000000001', name: '방문자', message: '<script>인사</script>\n반가워요!' }
const entry = { ...draft, created_at: '2026-12-03T01:02:03.123456+00:00' }

test('blank input and length limits are enforced before writing', () => {
  assert.ok(validateGuestbookInput(' \n', '안녕'))
  assert.ok(validateGuestbookInput('방문자', '\t\n'))
  assert.ok(validateGuestbookInput('가'.repeat(31), '안녕'))
  assert.ok(validateGuestbookInput('방문자', '가'.repeat(501)))
  assert.equal(validateGuestbookInput(' 가 ', '나'.repeat(500)), null)
})

test('pagination uses both timestamp and UUID so identical timestamps do not skip notes', async () => {
  let requested
  const client = clientWithFetch(async url => { requested = new URL(String(url)); return json([entry]) })
  assert.deepEqual(await fetchGuestbookPage(client, entry), [entry])
  assert.equal(requested.searchParams.get('limit'), String(guestbookPageSize))
  assert.equal(requested.searchParams.get('order'), 'created_at.desc,id.desc')
  const filter = requested.searchParams.get('or')
  assert.ok(filter.includes(`created_at.lt.${entry.created_at}`))
  assert.ok(filter.includes(`created_at.eq.${entry.created_at},id.lt.${entry.id}`))
})

test('a successful write returns server data and preserves Unicode, markup, and line breaks as text', async () => {
  const client = clientWithFetch(async (url, options) => {
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), draft)
    assert.equal(new URL(String(url)).searchParams.get('select'), 'id,name,message,created_at')
    return json(entry, 201)
  })
  assert.deepEqual(await saveGuestbookEntry(client, draft), entry)
})

test('retrying a committed write after a lost response returns the original note', async () => {
  let committed = false
  const client = clientWithFetch(async (url, options) => {
    if (options.method === 'POST') {
      if (!committed) {
        committed = true
        return json({ code: '08006', message: 'Response lost after commit' }, 503)
      }
      return json({ code: '23505', message: 'Duplicate id' }, 409)
    }
    assert.equal(new URL(String(url)).searchParams.get('id'), `eq.${draft.id}`)
    return json(entry)
  })
  await assert.rejects(saveGuestbookEntry(client, draft))
  assert.deepEqual(await saveGuestbookEntry(client, draft), entry)
})

test('permission failures propagate to the UI instead of reporting a successful save', async () => {
  const client = clientWithFetch(async () => json({ code: '42501', message: 'RLS denied' }, 403))
  await assert.rejects(saveGuestbookEntry(client, draft), error => error.code === '42501')
  await assert.rejects(fetchGuestbookPage(client), error => error.code === '42501')
})

test('wall order respects PostgreSQL microseconds and uses UUIDs for timestamp ties', () => {
  const older = { ...entry, id: 'z', created_at: '2026-12-03T01:02:03.123001+00:00' }
  const sameTime = { ...entry, id: 'z' }
  assert.deepEqual(sortGuestbookEntries([older, entry, sameTime]).map(note => note.id), ['z', entry.id, 'z'])
  assert.equal(sortGuestbookEntries([older, entry])[0], entry)
})
