import './navigation.css'

const pages = [ ['seoul-invaders', '🚇', 'SEOUL INVADERS'], ['hamworld', '🐹', 'HAM WORLD'], ['bubbles', '☁️', '뽁뽁이'], ['fire', '🔥', '불꽃'], ['dongri', '⭐', '슈'], ['garden', '🐷', '꽃밭'], ['sketchbook', '🎨', '스케치북'], ['typing', '⌨️', '타이핑'], ['claw', '🧸', '인형뽑기'], ['bath', '🛁', '목욕탕'], ['watertouch', '💧', 'WaterTouch'], ['snow', '❄️', 'Snow'], ['mamma', '🍕', 'Mamma Mia!'], ['rubber', '🫠', '고무 인간'], ['kirby', '⭐', 'KIRBY'], ['jumadeung', '◐', 'BLINK SCAN'], ['boxing', '🥊', 'BOXING'] ]
export function mountNavigation(page: string) {
  const navigationPages = [...pages, ['guestbook', '📝', '방명록']]
  const nav = document.createElement('nav')
  nav.className = 'page-navigation'
  nav.setAttribute('aria-label', '놀이 페이지 선택')
  const current = navigationPages.find(item => item[0] === page) || pages[0]
  nav.innerHTML = `<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="page-menu"><span class="menu-icon" aria-hidden="true">☰</span><span>예제 메뉴</span><strong>${current[1]} ${current[2]}</strong></button><div id="page-menu" class="page-tabs" hidden>${navigationPages.map(([id, icon, title]) => `<a href="?page=${id}" ${page === id ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon}</span><span>${title}</span></a>`).join('')}</div>`
  const toggle = nav.querySelector<HTMLButtonElement>('.menu-toggle')!
  const menu = nav.querySelector<HTMLElement>('.page-tabs')!
  const setOpen = (open: boolean) => { menu.hidden = !open; toggle.setAttribute('aria-expanded', String(open)) }
  toggle.onclick = () => setOpen(toggle.getAttribute('aria-expanded') !== 'true')
  document.addEventListener('click', event => { if (!nav.contains(event.target as Node)) setOpen(false) })
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) { setOpen(false); toggle.focus() } })
  document.body.append(nav)
  const guestbookLink = document.createElement('a')
  guestbookLink.className = 'guestbook-link'
  guestbookLink.href = '?page=guestbook'
  guestbookLink.textContent = '방명록'
  if (page === 'guestbook') guestbookLink.setAttribute('aria-current', 'page')
  document.body.append(guestbookLink)
}


