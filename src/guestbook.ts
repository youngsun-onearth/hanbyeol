import './guestbook.css'
import { guestbookClient, guestbookConfigurationError } from './supabase.ts'
import { fetchGuestbookPage, guestbookPageSize, saveGuestbookEntry, sortGuestbookEntries, validateGuestbookInput } from './guestbook-data.ts'
import type { GuestbookDraft, GuestbookEntry } from './guestbook-data.ts'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { reportGuestbookFailure } from './guestbook-errors.ts'
import { allocatePuzzlePositions, puzzleColumns, puzzlePathAt, puzzleRoomSize, puzzleSlots } from './guestbook-puzzle.ts'
import puzzleMaterials from './assets/guestbook/puzzle-materials.webp'

document.title = '방명록 · Little Pop Studio'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#f5f2eb')
document.querySelector('meta[name="description"]')?.setAttribute('content', '서로 다른 이야기들이 모여 하나의 퍼즐이 됩니다. 당신의 한 조각을 남겨 주세요.')
document.body.classList.add('guestbook-page')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="gb-page">
  <svg class="gb-svg-definitions" width="0" height="0" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="gb-piece-finish" x1="0" y1="0" x2=".4" y2="1"><stop stop-color="#fff" stop-opacity=".38"/><stop offset=".46" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#302211" stop-opacity=".16"/></linearGradient>
    ${[0, 1, 2, 3].map(material => `<pattern id="gb-material-${material}" patternUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140" viewBox="${material % 2 * 512} ${Math.floor(material / 2) * 512} 512 512"><image href="${puzzleMaterials}" width="1024" height="1024"/></pattern>`).join('')}
  </defs></svg>
  <header class="gb-heading">
    <div><p class="gb-eyebrow">LITTLE POP STUDIO · GUESTBOOK</p><h1>우리라는 <em>퍼즐.</em></h1></div>
    <div class="gb-heading-aside"><p>서로 다른 이야기들이 모여<br>하나의 풍경이 되는 곳.</p><button id="gb-write" class="gb-primary" type="button">나의 조각 남기기 <span aria-hidden="true">＋</span></button></div>
  </header>
  <section class="gb-wall" aria-labelledby="gb-wall-title">
    <div class="gb-wall-header">
      <div><span class="gb-section-label">THE GUESTBOOK GALLERY</span><h2 id="gb-wall-title">함께 완성하는 벽 <span id="gb-count">0</span></h2></div>
      <button id="gb-refresh" class="gb-secondary" type="button">새로고침 <span aria-hidden="true">↻</span></button>
    </div>
    <div id="gb-gallery-viewport" class="gb-gallery-viewport" tabindex="0" role="region" aria-label="퍼즐 전시장. 좌우로 스크롤하여 조각을 둘러보세요.">
      <div class="gb-gallery-room">
        <div class="gb-gallery-light" aria-hidden="true"></div>
        <ul id="gb-notes" class="gb-notes" role="list" aria-label="퍼즐 방명록"></ul>
        <div class="gb-museum-label"><span>A PIECE OF US</span><p>한 사람, 한 조각.<br>계속 이어지는 우리의 이야기.</p><span id="gb-room-caption">WALL 01</span></div>
      </div>
    </div>
    <div class="gb-gallery-toolbar">
      <p class="gb-gallery-hint">조각을 누르면 이야기를 읽을 수 있어요.<span>옆으로 움직여 벽을 둘러보세요.</span></p>
      <div id="gb-room-navigation" class="gb-room-navigation" hidden aria-label="전시 벽 이동">
        <button id="gb-room-prev" class="gb-secondary" type="button" aria-label="이전 전시 벽">←</button>
        <span id="gb-room-number" aria-live="polite">1 / 1</span>
        <button id="gb-room-next" class="gb-secondary" type="button" aria-label="다음 전시 벽">→</button>
      </div>
    </div>
    <div class="gb-wall-status">
      <p id="gb-connection" class="gb-connection" role="status" aria-live="polite">방명록에 연결하고 있어요.</p>
      <p id="gb-list-status" class="gb-list-status" role="status" aria-live="polite"></p>
      <p class="gb-empty" id="gb-empty" hidden>아직 비어 있는 벽이에요. 첫 번째 이야기를 남겨 주세요.</p>
      <p id="gb-arrival" class="gb-arrival" role="status" aria-live="polite"></p>
      <button id="gb-more" class="gb-secondary gb-more" type="button" hidden>이전 방명록 더 보기</button>
    </div>
  </section>
  <section class="gb-compose" aria-labelledby="gb-compose-title">
    <div class="gb-compose-heading">
      <p class="gb-section-label">LEAVE A LITTLE PIECE</p>
      <h2 id="gb-compose-title">이 벽에,<br>당신의 자리를 남겨 주세요.</h2>
      <p class="gb-compose-intro">짧은 인사도, 오래 간직한 이야기도 좋아요.<br>당신이 남긴 마음은 하나의 조각이 되어<br>우리의 벽에 오래 머무를 거예요.</p>
      <div class="gb-desk-piece" id="gb-desk-piece" aria-hidden="true"><span>your<br>little piece.</span></div>
    </div>
    <div class="gb-writing-desk">
      <form id="gb-form">
        <fieldset id="gb-fields">
          <label for="gb-name">이름 <span>최대 30자</span></label>
          <input id="gb-name" name="name" placeholder="어떻게 불러드릴까요?" maxlength="30" autocomplete="nickname" required>
          <label for="gb-message">하고 싶은 말</label>
          <textarea id="gb-message" name="message" placeholder="오늘의 기분, 짧은 인사, 하고 싶은 이야기…" maxlength="500" rows="4" aria-describedby="gb-counter gb-public-note" required></textarea>
          <p class="gb-counter" id="gb-counter">0 / 500</p>
          <p class="gb-public-note" id="gb-public-note">이름과 내용은 모두에게 공개됩니다.<br>서로에게 다정한 한마디를 남겨 주세요.</p>
          <button class="gb-submit" type="submit"><span id="gb-submit-label">작성하기</span><span aria-hidden="true">＋</span></button>
        </fieldset>
        <p class="gb-form-status" id="gb-form-status" role="status" aria-live="polite" aria-atomic="true"></p>
      </form>
    </div>
  </section>
  <footer class="gb-bottom"><span>LITTLE POP STUDIO</span><p>어떤 모양의 마음이든, 여기에는 당신의 자리가 있어요.</p><a href="?">메인으로 돌아가기</a></footer>
</main>
<dialog id="gb-read-dialog" class="gb-read-dialog" aria-labelledby="gb-read-title">
  <button id="gb-read-close" class="gb-read-close" type="button" aria-label="이야기 닫기">×</button>
  <p class="gb-section-label">ONE PIECE OF OUR STORY</p>
  <h2 id="gb-read-title"></h2>
  <time id="gb-read-date"></time>
  <p id="gb-read-message"></p>
</dialog>`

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
const readDialog = element<HTMLDialogElement>('gb-read-dialog')
const entries = new Map<string, GuestbookEntry>()
const noteElements = new Map<string, HTMLLIElement>()
const galleryViewport = element('gb-gallery-viewport')
let positions = new Map<string, number>()
let currentRoom = 0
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

function createPuzzleShape(cell: number, material = 0) {
  const path = puzzlePathAt(cell)
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  shape.setAttribute('viewBox', '-20 -20 140 140')
  shape.setAttribute('aria-hidden', 'true')
  shape.setAttribute('focusable', 'false')
  shape.classList.add('gb-piece-shape')
  shape.innerHTML = `<path class="gb-piece-thickness" d="${path}" transform="translate(.5 2.2)"/>
    <path class="gb-piece-base" d="${path}"/>
    <path class="gb-piece-material" d="${path}" fill="url(#gb-material-${material})"/>
    <path class="gb-piece-tint" d="${path}"/>
    <path class="gb-piece-finish" d="${path}" fill="url(#gb-piece-finish)"/>
    <path class="gb-piece-bevel" d="${path}"/>`
  return shape
}

element('gb-desk-piece').prepend(createPuzzleShape(13))
element('gb-write').addEventListener('click', () => {
  nameInput.scrollIntoView({ behavior: motionPreference(), block: 'center' })
  nameInput.focus({ preventScroll: true })
})

function motionPreference(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
}

function animatePiece(item: HTMLElement) {
  if (motionPreference() !== 'instant') item.classList.add('gb-note-new')
}

function showPiece(id: string, focus = false) {
  const item = noteElements.get(id)
  if (!item?.isConnected) return
  // Scroll the gallery itself horizontally; remote messages never move the page.
  const viewportBounds = galleryViewport.getBoundingClientRect()
  const pieceBounds = item.getBoundingClientRect()
  galleryViewport.scrollTo({ left: galleryViewport.scrollLeft + pieceBounds.left - viewportBounds.left - (viewportBounds.width - pieceBounds.width) / 2, behavior: motionPreference() })
  if (focus) {
    galleryViewport.scrollIntoView({ behavior: motionPreference(), block: 'center' })
    item.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }
}

function openStory(entry: GuestbookEntry) {
  element('gb-read-title').textContent = `${entry.name}님의 이야기`
  const date = element<HTMLTimeElement>('gb-read-date')
  date.dateTime = entry.created_at
  date.textContent = dateFormatter.format(new Date(entry.created_at))
  element('gb-read-message').textContent = entry.message
  readDialog.dataset.color = noteElements.get(entry.id)?.dataset.color ?? '0'
  readDialog.dataset.entryId = entry.id
  readDialog.showModal()
}

element('gb-read-close').addEventListener('click', () => readDialog.close())
readDialog.addEventListener('close', () => {
  const id = readDialog.dataset.entryId
  const position = id ? positions.get(id) : undefined
  if (id && position !== undefined) {
    currentRoom = Math.floor(position / puzzleRoomSize)
    render()
    showPiece(id, true)
  } else galleryViewport.focus({ preventScroll: true })
})
readDialog.addEventListener('click', event => {
  const bounds = readDialog.getBoundingClientRect()
  if (event.target === readDialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) readDialog.close()
})

function setFormStatus(message: string, error = false) {
  formStatus.textContent = message
  formStatus.classList.toggle('gb-error', error)
}

function createNote(entry: GuestbookEntry, cell: number) {
  const item = document.createElement('li')
  item.className = 'gb-note'
  // Stable colors, even when the page is refreshed. Pieces stay aligned.
  const seed = Array.from(entry.id).reduce((sum, character) => sum + character.charCodeAt(0), 0)
  item.dataset.color = String(seed % 8)
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'gb-piece-open'
  button.setAttribute('aria-label', `${entry.name}님의 방명록 전체 읽기`)
  button.setAttribute('aria-haspopup', 'dialog')
  const content = document.createElement('span')
  content.className = 'gb-piece-content'
  const index = document.createElement('span')
  index.className = 'gb-note-index'
  index.setAttribute('aria-hidden', 'true')
  const message = document.createElement('span')
  message.className = 'gb-note-message'
  message.textContent = entry.message
  const signature = document.createElement('span')
  signature.className = 'gb-note-signature'
  const author = document.createElement('strong')
  author.textContent = entry.name
  const date = document.createElement('time')
  date.dateTime = entry.created_at
  date.textContent = dateFormatter.format(new Date(entry.created_at))
  signature.append(author, date)
  content.append(index, message, signature)
  button.append(createPuzzleShape(cell, [0, 1, 2, 3, 0, 0, 3, 2][seed % 8]), content)
  button.addEventListener('click', () => openStory(entry))
  item.append(button)
  item.addEventListener('animationend', event => {
    if (event.target === button) item.classList.remove('gb-note-new')
  })
  return item
}

function render(animatedIds = new Set<string>()) {
  const focusedPiece = notes.contains(document.activeElement) ? document.activeElement as HTMLElement : null
  const sorted = sortGuestbookEntries(entries.values())
  positions = allocatePuzzlePositions(sorted.map(entry => entry.id), positions)
  const roomCount = Math.max(1, Math.ceil((Math.max(-1, ...positions.values()) + 1) / puzzleRoomSize))
  const arrivingId = animatedIds.values().next().value
  if (arrivingId && positions.has(arrivingId)) currentRoom = Math.floor(positions.get(arrivingId)! / puzzleRoomSize)
  currentRoom = Math.max(0, Math.min(currentRoom, roomCount - 1))
  for (const [id, item] of noteElements) {
    if (!entries.has(id)) { item.remove(); noteElements.delete(id) }
  }
  const fragment = document.createDocumentFragment()
  const occupied = new Set<number>()
  for (const entry of sorted) {
    const position = positions.get(entry.id)!
    if (Math.floor(position / puzzleRoomSize) !== currentRoom) continue
    const cell = puzzleSlots[position % puzzleRoomSize]
    occupied.add(cell)
    let item = noteElements.get(entry.id)
    if (!item) {
      item = createNote(entry, cell)
      noteElements.set(entry.id, item)
    }
    if (animatedIds.has(entry.id)) animatePiece(item)
    positionPiece(item, cell)
    item.querySelector('.gb-note-index')!.textContent = `${String(position + 1).padStart(3, '0')}`
    fragment.append(item)
  }
  // White shapes and recessed holes belong to the installation, not to fake posts.
  for (const cell of puzzleSlots) {
    if (occupied.has(cell)) continue
    const empty = document.createElement('li')
    empty.className = 'gb-note gb-note-placeholder'
    const recessed = [3, 9, 17, 25, 29].includes(cell)
    if (recessed) empty.classList.add('gb-note-recess')
    empty.setAttribute('aria-hidden', 'true')
    positionPiece(empty, cell)
    empty.append(createPuzzleShape(cell, recessed ? 1 : 0))
    fragment.append(empty)
  }
  notes.replaceChildren(fragment)
  if (focusedPiece?.isConnected) focusedPiece.focus({ preventScroll: true })
  else if (focusedPiece) galleryViewport.focus({ preventScroll: true })
  element('gb-count').textContent = `${entries.size}개의 조각`
  element('gb-empty').hidden = !loaded || entries.size !== 0
  element('gb-room-caption').textContent = `WALL ${String(currentRoom + 1).padStart(2, '0')}`
  element('gb-room-number').textContent = `${currentRoom + 1} / ${roomCount}`
  element('gb-room-navigation').hidden = roomCount === 1
  element<HTMLButtonElement>('gb-room-prev').disabled = currentRoom === 0
  element<HTMLButtonElement>('gb-room-next').disabled = currentRoom === roomCount - 1
  moreButton.hidden = !hasMore
  if (arrivingId) {
    element('gb-arrival').textContent = '새로운 이야기가 벽에 더해졌어요.'
    requestAnimationFrame(() => showPiece(arrivingId))
  }
}

function positionPiece(item: HTMLLIElement, cell: number) {
  item.style.gridColumn = String(cell % puzzleColumns + 1)
  item.style.gridRow = String(Math.floor(cell / puzzleColumns) + 1)
}

function receiveEntry(entry: GuestbookEntry) {
  const isNew = !entries.has(entry.id)
  pendingChanges?.set(entry.id, entry)
  entries.set(entry.id, entry)
  render(isNew ? new Set([entry.id]) : undefined)
}

element('gb-room-prev').addEventListener('click', () => { currentRoom--; render() })
element('gb-room-next').addEventListener('click', () => { currentRoom++; render() })

async function loadEntries(reset = true) {
  if (!guestbookClient || stopped) return
  if (loading) { if (reset) queuedRefresh = true; return }
  loading = true
  pendingChanges = new Map()
  refreshButton.disabled = moreButton.disabled = true
  notes.setAttribute('aria-busy', 'true')
  listStatus.textContent = reset ? '이야기들을 불러오고 있어요.' : '이전 이야기들을 불러오고 있어요.'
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
  submitLabel.textContent = '조각을 맞추는 중…'
  setFormStatus('이야기를 저장하고 있어요.')
  try {
    const saved = await saveGuestbookEntry(guestbookClient, retryDraft)
    if (stopped) return
    receiveEntry(saved)
    const savedRoom = Math.floor(positions.get(saved.id)! / puzzleRoomSize)
    if (currentRoom !== savedRoom) { currentRoom = savedRoom; render() }
    const savedPiece = noteElements.get(saved.id)
    if (savedPiece) animatePiece(savedPiece)
    requestAnimationFrame(() => showPiece(saved.id, true))
    retryDraft = null
    messageInput.value = ''
    element('gb-counter').textContent = '0 / 500'
    setFormStatus('당신의 조각이 더해졌어요. 이야기를 남겨주셔서 고마워요!')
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
      connection.textContent = live ? '새로운 이야기가 도착하면 퍼즐이 함께 채워져요.' : '실시간 연결을 다시 시도하고 있어요. 새로고침으로 새 글을 확인할 수 있어요.'
      // Fetch again after joining/rejoining to cover changes missed while disconnected.
      if (live) void loadEntries()
    })
}

if (!guestbookClient) {
  fields.disabled = refreshButton.disabled = true
  connection.textContent = guestbookConfigurationError
  listStatus.textContent = '연결이 준비되면 이곳에 여러분의 퍼즐 조각이 채워져요.'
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
render()
requestAnimationFrame(() => { galleryViewport.scrollLeft = (galleryViewport.scrollWidth - galleryViewport.clientWidth) / 2 })
