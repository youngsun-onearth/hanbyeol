import './guestbook.css'
import { guestbookClient, guestbookConfigurationError } from './supabase.ts'
import { fetchGuestbookPage, guestbookPageSize, saveGuestbookEntry, sortGuestbookEntries, validateGuestbookInput } from './guestbook-data.ts'
import type { GuestbookDraft, GuestbookEntry } from './guestbook-data.ts'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { reportGuestbookFailure } from './guestbook-errors.ts'

document.title = '방명록 · Little Pop Studio'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#101214')
document.querySelector('meta[name="description"]')?.setAttribute('content', '잠깐의 인사, 오래 남는 메모. 포스트잇에 마음을 남겨 주세요.')
document.body.classList.add('guestbook-page')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="gb-page">
  <div class="gb-heading">
    <a class="gb-brand" href="?">LITTLE POP STUDIO <span aria-hidden="true">↗</span></a>
    <p class="gb-eyebrow">A LITTLE NOTE, A LITTLE CONNECTION.</p>
    <h1>잠깐의 인사,<br>오래 남는 메모.</h1>
    <p class="gb-intro">이곳에서의 작은 순간을 한 장에 남겨 주세요.<br>여러분의 이야기가 모여 우리의 벽이 됩니다.</p>
  </div>
  <div class="gb-layout">
    <section class="gb-compose" aria-labelledby="gb-compose-title">
      <div class="gb-section-label"><span>WRITE A NOTE</span><span aria-hidden="true">↙</span></div>
      <h2 id="gb-compose-title">어떤 마음으로 오셨나요?</h2>
      <form id="gb-form">
        <fieldset id="gb-fields">
          <label for="gb-name">이름 <span>최대 30자</span></label>
          <input id="gb-name" name="name" placeholder="어떻게 불러드릴까요?" maxlength="30" autocomplete="nickname" required>
          <label for="gb-message">하고 싶은 말</label>
          <textarea id="gb-message" name="message" placeholder="오늘의 기분, 짧은 인사, 하고 싶은 이야기…" maxlength="500" rows="6" aria-describedby="gb-counter gb-public-note" required></textarea>
          <p class="gb-counter" id="gb-counter">0 / 500</p>
          <p class="gb-public-note" id="gb-public-note">이름과 내용은 모두에게 공개됩니다.<br>서로에게 다정한 한마디를 남겨 주세요.</p>
          <button class="gb-submit" type="submit"><span id="gb-submit-label">작성하기</span><span aria-hidden="true">↗</span></button>
        </fieldset>
        <p class="gb-form-status" id="gb-form-status" role="status" aria-live="polite" aria-atomic="true"></p>
      </form>
    </section>
    <section class="gb-wall" aria-labelledby="gb-wall-title">
      <div class="gb-wall-header">
        <div><p class="gb-section-label">OUR LITTLE WALL</p><h2 id="gb-wall-title">남겨진 마음들 <span id="gb-count">0</span></h2></div>
        <button id="gb-refresh" class="gb-secondary" type="button">새로고침 <span aria-hidden="true">↻</span></button>
      </div>
      <p id="gb-connection" class="gb-connection" role="status" aria-live="polite">방명록에 연결하고 있어요.</p>
      <p id="gb-list-status" class="gb-list-status" role="status" aria-live="polite"></p>
      <div class="gb-empty" id="gb-empty" hidden><span aria-hidden="true">✎</span><h3>아직 비어 있는 작은 벽.</h3><p>첫 번째 포스트잇의 주인공이 되어 주세요.</p></div>
      <ul id="gb-notes" class="gb-notes" aria-label="최신순 방명록"></ul>
      <button id="gb-more" class="gb-secondary gb-more" type="button" hidden>이전 방명록 더 보기</button>
    </section>
  </div>
  <p class="gb-bottom">작은 메모 하나가 누군가의 하루를 바꿀지도 몰라요.</p>
</main>`

function element<T extends HTMLElement>(id: string) { return document.getElementById(id) as T }
const form = element<HTMLFormElement>('gb-form')
const fields = element<HTMLFieldSetElement>('gb-fields')
const nameInput = element<HTMLInputElement>('gb-name')
const messageInput = element<HTMLTextAreaElement>('gb-message')
const submitLabel = element<HTMLSpanElement>('gb-submit-label')
const formStatus = element<HTMLParagraphElement>('gb-form-status')
const listStatus = element<HTMLParagraphElement>('gb-list-status')
const connection = element<HTMLParagraphElement>('gb-connection')
const notes = element<HTMLUListElement>('gb-notes')
const refreshButton = element<HTMLButtonElement>('gb-refresh')
const moreButton = element<HTMLButtonElement>('gb-more')
const entries = new Map<string, GuestbookEntry>()
const noteElements = new Map<string, HTMLLIElement>()
const dateFormatter = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
let cursor: GuestbookEntry | undefined
let hasMore = false
let loading = false
let loaded = false
let submitting = false
let stopped = false
let queuedRefresh = false
let pendingChanges: Map<string, GuestbookEntry | null> | null = null
let retryDraft: GuestbookDraft | null = null
let channel: RealtimeChannel | null = null
let lastRealtimeStatus = ''

function setFormStatus(message: string, error = false) {
  formStatus.textContent = message
  formStatus.classList.toggle('gb-error', error)
}

function createNote(entry: GuestbookEntry, animate: boolean) {
  const item = document.createElement('li')
  item.className = 'gb-note'
  if (animate) item.classList.add('gb-note-new')
  // Stable paper colors and angles, even when the page is refreshed.
  const seed = Array.from(entry.id).reduce((sum, character) => sum + character.charCodeAt(0), 0)
  item.dataset.color = String(seed % 5)
  item.style.setProperty('--gb-tilt', `${((seed % 13) - 6) * .35}deg`)
  const message = document.createElement('p')
  message.className = 'gb-note-message'
  message.textContent = entry.message
  const signature = document.createElement('div')
  signature.className = 'gb-note-signature'
  const author = document.createElement('strong')
  author.textContent = entry.name
  const date = document.createElement('time')
  date.dateTime = entry.created_at
  date.textContent = dateFormatter.format(new Date(entry.created_at))
  signature.append(author, date)
  item.append(message, signature)
  item.addEventListener('animationend', () => item.classList.remove('gb-note-new'), { once: true })
  return item
}

function render(animatedIds = new Set<string>()) {
  for (const [id, item] of noteElements) {
    if (!entries.has(id)) { item.remove(); noteElements.delete(id) }
  }
  const fragment = document.createDocumentFragment()
  for (const entry of sortGuestbookEntries(entries.values())) {
    let item = noteElements.get(entry.id)
    if (!item) {
      item = createNote(entry, animatedIds.has(entry.id))
      noteElements.set(entry.id, item)
    }
    fragment.append(item)
  }
  notes.replaceChildren(fragment)
  element('gb-count').textContent = String(entries.size)
  element('gb-empty').hidden = !loaded || entries.size !== 0
  moreButton.hidden = !hasMore
}

function receiveEntry(entry: GuestbookEntry) {
  const isNew = !entries.has(entry.id)
  pendingChanges?.set(entry.id, entry)
  entries.set(entry.id, entry)
  render(isNew ? new Set([entry.id]) : undefined)
}

async function loadEntries(reset = true) {
  if (!guestbookClient || stopped) return
  if (loading) { if (reset) queuedRefresh = true; return }
  loading = true
  pendingChanges = new Map()
  refreshButton.disabled = moreButton.disabled = true
  notes.setAttribute('aria-busy', 'true')
  listStatus.textContent = reset ? '메모들을 불러오고 있어요.' : '이전 메모들을 불러오고 있어요.'
  listStatus.classList.remove('gb-error')
  try {
    const page = await fetchGuestbookPage(guestbookClient, reset ? undefined : cursor)
    if (stopped) return
    if (reset) entries.clear()
    for (const entry of page) entries.set(entry.id, entry)
    // Preserve INSERT/DELETE events and successful writes received during the fetch.
    for (const [id, entry] of pendingChanges) {
      if (entry) entries.set(id, entry)
      else entries.delete(id)
    }
    cursor = page.at(-1)
    hasMore = page.length === guestbookPageSize
    loaded = true
    listStatus.textContent = ''
    render()
  } catch (error) {
    if (!stopped) {
      listStatus.textContent = reportGuestbookFailure(error, 'load')
      listStatus.classList.add('gb-error')
    }
  } finally {
    loading = false
    pendingChanges = null
    refreshButton.disabled = moreButton.disabled = false
    notes.removeAttribute('aria-busy')
    if (queuedRefresh && !stopped) { queuedRefresh = false; void loadEntries() }
  }
}

messageInput.addEventListener('input', () => { element('gb-counter').textContent = `${messageInput.value.length} / 500` })
form.addEventListener('submit', async event => {
  event.preventDefault()
  if (!guestbookClient || submitting || stopped) return
  const name = nameInput.value.trim(), message = messageInput.value.trim()
  const validation = validateGuestbookInput(name, message)
  if (validation) { setFormStatus(validation, true); return }
  if (!retryDraft || retryDraft.name !== name || retryDraft.message !== message) {
    retryDraft = { id: crypto.randomUUID(), name, message }
  }
  submitting = true
  fields.disabled = true
  form.setAttribute('aria-busy', 'true')
  submitLabel.textContent = '붙이는 중…'
  setFormStatus('메모를 저장하고 있어요.')
  try {
    const saved = await saveGuestbookEntry(guestbookClient, retryDraft)
    if (stopped) return
    receiveEntry(saved)
    retryDraft = null
    messageInput.value = ''
    element('gb-counter').textContent = '0 / 500'
    setFormStatus('메모를 붙였어요. 마음을 남겨주셔서 고마워요!')
  } catch (error) {
    if (!stopped) setFormStatus(`${reportGuestbookFailure(error, 'save')} 입력한 내용은 남겨 두었어요.`, true)
  } finally {
    submitting = false
    fields.disabled = false
    form.removeAttribute('aria-busy')
    submitLabel.textContent = '작성하기'
  }
})

refreshButton.addEventListener('click', () => { void loadEntries() })
moreButton.addEventListener('click', () => { void loadEntries(false) })

function subscribe() {
  if (!guestbookClient || channel) return
  channel = guestbookClient.channel('guestbook-wall')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'guestbook_entries' }, payload => {
      if (!stopped) receiveEntry(payload.new as GuestbookEntry)
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'guestbook_entries' }, payload => {
      if (stopped) return
      const id = payload.old.id as string
      pendingChanges?.set(id, null)
      entries.delete(id)
      render()
    })
    .subscribe((status, error) => {
      if (stopped) return
      if (status !== lastRealtimeStatus && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
        reportGuestbookFailure(error ?? new Error(status === 'TIMED_OUT' ? 'timed out' : 'realtime connection failed'), 'realtime')
      }
      lastRealtimeStatus = status
      const live = status === 'SUBSCRIBED'
      connection.classList.toggle('gb-connected', live)
      connection.textContent = live ? '새로운 마음이 도착하면 여기에 바로 붙여 드려요.' : '실시간 연결을 다시 시도하고 있어요. 새로고침으로 새 글을 확인할 수 있어요.'
      // Fetch again after joining/rejoining to cover changes missed while disconnected.
      if (live) void loadEntries()
    })
}

if (!guestbookClient) {
  fields.disabled = refreshButton.disabled = true
  connection.textContent = guestbookConfigurationError
  listStatus.textContent = '연결이 준비되면 이곳에 여러분의 메모가 붙어요.'
} else {
  void loadEntries()
  subscribe()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !stopped) void loadEntries()
  })
  window.addEventListener('online', () => { void loadEntries() })
  window.addEventListener('pagehide', () => {
    stopped = true
    if (channel) { void guestbookClient?.removeChannel(channel); channel = null }
  })
  window.addEventListener('pageshow', event => {
    if (event.persisted) { stopped = false; queuedRefresh = false; subscribe(); void loadEntries() }
  })
}
