import { mountNavigation } from './navigation.ts'

const selected = new URLSearchParams(location.search).get('page')
const requested = selected === 'blinkscan' || selected === 'blink-scan' ? 'jumadeung' : selected
const page = requested === 'seoul-invaders' || requested === 'guestbook' || requested === 'hamworld' || requested === 'boxing' || requested === 'jumadeung' || requested === 'kirby' || requested === 'rubber' || requested === 'mamma' || requested === 'snow' || requested === 'watertouch' || requested === 'fire' || requested === 'dongri' || requested === 'garden' || requested === 'sketchbook' || requested === 'typing' || requested === 'claw' || requested === 'bath' ? requested : 'bubbles'
async function bootstrap(){
if (page === 'seoul-invaders') await import('./seoul-invaders.ts')
else if (page === 'guestbook') await import('./guestbook.ts')
else if (page === 'hamworld') await import('./hamworld.ts')
else if (page === 'boxing') await import('./boxing.ts')
else if (page === 'jumadeung') await import('./jumadeung.tsx')
else if (page === 'kirby') await import('./kirby.ts')
else if (page === 'rubber') await import('./rubber.ts')
else if (page === 'mamma') await import('./mamma.ts')
else if (page === 'snow') await import('./snow.ts')
else if (page === 'watertouch') await import('./watertouch.ts')
else if (page === 'fire') await import('./fire.ts')
else if (page === 'dongri') await import('./dongri.ts')
else if (page === 'garden') await import('./garden.ts')
else if (page === 'sketchbook') await import('./sketchbook.ts')
else if (page === 'typing') await import('./typing.ts')
else if (page === 'claw') await import('./claw.ts')
else if (page === 'bath') await import('./bath.ts')
else await import('./bubbles.ts')
mountNavigation(page)
}
void bootstrap().catch(error=>{console.error('[INTERACTIVE LAB] 페이지 초기화 실패',error);mountNavigation(page)})


