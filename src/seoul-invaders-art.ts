import { SubwayGame, worldWidth } from './seoul-invaders-engine.ts'
import type { Enemy } from './seoul-invaders-engine.ts'
import type { Station } from '../supabase/functions/_shared/subway.ts'

// Original canvas artwork: crisp ink outlines and warm, flat Flash-era colors.
export function drawStation(ctx: CanvasRenderingContext2D, game: SubwayGame, station: Station, time: number, reducedMotion: boolean) {
  const c = ctx, camera = game.camera
  const box = (x: number, y: number, w: number, h: number, fill: string, radius = 0, stroke = '') => {
    c.beginPath(); c.roundRect(x, y, w, h, radius); c.fillStyle = fill; c.fill()
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke() }
  }
  const oval = (x: number, y: number, rx: number, ry: number, fill: string, stroke = '') => {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill()
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2.5; c.stroke() }
  }
  const text = (value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center') => {
    c.fillStyle = color; c.font = `bold ${size}px "Malgun Gothic", sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(value, x, y)
  }
  const line = (x: number, y: number, x2: number, y2: number, color: string, width = 2) => {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.strokeStyle = color; c.lineWidth = width; c.stroke()
  }
  c.clearRect(0, 0, 1200, 600)
  box(0, 0, 1200, 600, '#eae6d8')
  c.save(); c.translate(-camera * .65, 0)
  box(0, 79, worldWidth + 1000, 300, station.tile)
  for (let y = 82; y < 375; y += 35) {
    line(0, y, 4300, y, '#c8c4b54d')
    for (let x = y % 2 * 35; x < 4200; x += 70) line(x, y, x, y + 35, '#c8c4b54d', 1)
  }
  box(0, 174, 4300, 11, station.color)
  for (let x = 90; x < 3900; x += 710) {
    box(x, 102, 360, 64, '#fffcf0', 6, '#96998c')
    oval(x + 35, 134, 23, 23, station.color)
    text(station.number, x + 35, 134, 13, '#fff')
    text(station.name, x + 172, 127, 27, '#3b4543')
    text(station.english, x + 172, 150, 11, '#6e7770')
    text('→', x + 322, 131, 24, station.color)
    box(x + 28, 208, 133, 142, '#fef8e9', 2, '#a6a395')
    box(x + 35, 215, 119, 80, ['#a9c5b3', '#ddada0', '#c5c1df'][Math.floor(x / 710) % 3])
    oval(x + 92, 252, 22, 22, '#fff2c9')
    box(x + 52, 269, 83, 26, '#6d926c', 16)
    text(station.poster, x + 95, 313, 17, '#46564b')
    text('잠깐, 쉬어가도 괜찮아요.', x + 95, 334, 8, '#8c8c76')
    box(x + 185, 211, 132, 139, '#f4ecd7', 2, '#a6a395')
    text('매일의 작은 모험', x + 251, 233, 13, '#6b6950')
    oval(x + 250, 278, 32, 28, '#e9b066')
    text('☺', x + 250, 275, 32, '#674d30')
    text('우리 동네 · 우리 이야기', x + 251, 326, 9, '#857961')
  }
  c.restore()
  // Suspended ceiling and fluorescent lights.
  box(0, 0, 1200, 71, '#d0d7cf')
  for (let x = -camera * .3 % 150; x < 1250; x += 150) line(x, 0, x - 28, 69, '#b3bdb4')
  box(0, 65, 1200, 16, '#a8b5ad')
  for (let x = 60 - camera * .3 % 400; x < 1300; x += 400) {
    box(x, 25, 240, 15, '#929f97', 3)
    box(x + 4, 28, 232, 7, '#ffffed', 2)
  }
  // The destination board belongs to the station, not to the HUD.
  c.save(); c.translate(-camera * .45, 0)
  for (let x = 460; x < 2500; x += 1200) {
    line(x + 15, 0, x + 15, 86, '#6d7972', 4); line(x + 270, 0, x + 270, 86, '#6d7972', 4)
    box(x, 85, 290, 75, '#455c51', 5, '#33483f')
    text(station.next + ' 방면', x + 145, 108, 17, '#fff9e4')
    text(game.train ? (game.train.phase === 'leaving' ? '열차가 출발합니다' : '열차가 들어오고 있습니다') : '안전선 뒤에서 기다려 주세요', x + 145, 138, 12, '#f3d278')
  }
  c.restore()
  box(0, 354, 1200, 42, '#69786e')
  line(0, 372, 1200, 372, '#b2b7ab', 6)
  // Each train is an animated set of carriages behind the platform.
  if (game.train) {
    const train = game.train
    c.save(); c.translate(-camera + train.offset, 0)
    const open = train.phase === 'stopped' ? Math.min(1, train.time * 2) : 0
    for (let x = -280; x < worldWidth + 300; x += 332) {
      box(x, 180, 323, 180, '#cdd9d6', 16, '#778c86')
      box(x + 4, 185, 315, 14, '#f1f4e8', 8)
      box(x, 300, 323, 15, station.color)
      box(x + 8, 338, 307, 16, '#b0c1bc', 4)
      for (const wx of [18, 232]) {
        box(x + wx, 213, 73, 73, '#718d8c', 8, '#a5b9b2')
        box(x + wx + 5, 217, 63, 44, '#bdd7d1', 5)
        line(x + wx + 10, 259, x + wx + 49, 221, '#dceddf', 4)
        box(x + wx + 6, 267, 61, 13, '#749885', 2)
      }
      box(x + 112, 207, 98, 132, '#48615a', 3, '#7f9890')
      const doorWidth = 47 * (1 - open)
      box(x + 114, 210, doorWidth, 126, '#d7e0db', 0)
      box(x + 208 - doorWidth, 210, doorWidth, 126, '#d7e0db', 0)
      if (open < .2) {
        box(x + 121, 218, 31, 61, '#9bbfb8', 4, '#8caaa1')
        box(x + 170, 218, 31, 61, '#9bbfb8', 4, '#8caaa1')
        line(x + 161, 209, x + 161, 336, '#7e948a', 2)
      }
      oval(x + 54, 362, 14, 14, '#47584f'); oval(x + 269, 362, 14, 14, '#47584f')
    }
    c.restore()
  }
  // Platform tiles, safety strip, arrows and perspective seams.
  box(0, 386, 1200, 214, '#c8c7b6')
  box(0, 386, 1200, 9, '#a69e83')
  box(0, 400, 1200, 18, '#eac45c')
  for (let x = -camera % 20; x < 1210; x += 20) { oval(x, 406, 2, 2, '#b99c41'); oval(x + 7, 413, 2, 2, '#b99c41') }
  for (const y of [441, 488, 544, 599]) line(0, y, 1200, y, '#a8ad9b', 1)
  for (let x = -camera % 135 - 150; x < 1400; x += 135) line(x, 420, x - 70, 600, '#a8ad9b', 1)
  for (let x = 160 - camera % 450; x < 1300; x += 450) {
    text('↓', x, 443, 26, '#f7f3df'); text('↑', x + 44, 443, 26, '#8d9d89')
    text('내리는 문', x, 469, 9, '#7b8575')
  }
  // Columns and platform furniture anchor the long horizontal scene.
  c.save(); c.translate(-camera, 0)
  for (let x = 50; x < worldWidth; x += 760) {
    box(x + 4, 80, 45, 307, '#e2e0cd', 1, '#a5ad9a')
    box(x + 37, 80, 12, 307, '#c2c7b5')
    for (let y = 89; y < 380; y += 35) line(x + 5, y, x + 37, y, '#c5c8b7', 1)
    box(x + 4, 166, 45, 40, station.color)
    text(station.line, x + 25, 186, 22, '#fff')
    box(x, 381, 55, 12, '#98a794', 2)
  }
  for (let x = 890; x < worldWidth; x += 1200) {
    box(x, 352, 116, 15, '#c08c5f', 5, '#876e54')
    box(x + 9, 316, 98, 29, '#c49c73', 5, '#876e54')
    line(x + 15, 366, x + 15, 392, '#6d7e70', 6); line(x + 101, 366, x + 101, 392, '#6d7e70', 6)
    box(x + 150, 320, 41, 73, '#849c89', 5, '#687c6e')
    box(x + 155, 331, 31, 12, '#40574b', 4)
    text('♻', x + 170, 367, 21, '#e3e8d5')
  }
  const drawEnemy = (enemy: Enemy) => {
    const bob = reducedMotion ? 0 : Math.sin(time * 6 + enemy.id) * 3
    const colors = ['#aacb77', '#daa2ac', '#e5bd75']
    c.save(); c.translate(enemy.x, enemy.y)
    oval(0, 1, 25, 7, '#606c5935')
    if (enemy.hurt > 0) c.globalAlpha = .65
    oval(-13, -3, 9, 5, '#667a4f'); oval(13, -3, 9, 5, '#667a4f')
    if (enemy.kind === 2) {
      box(-23, -51 + bob, 46, 48, colors[enemy.kind], 11, '#7c6648')
      box(-12, -59 + bob, 24, 12, '#f4d896', 4, '#7c6648')
    } else {
      oval(-13, -46 + bob, 7, 14, colors[enemy.kind], '#67764f')
      oval(13, -46 + bob, 7, 14, colors[enemy.kind], '#67764f')
      oval(0, -24 + bob, 26, 26, colors[enemy.kind], '#67764f')
    }
    oval(-9, -28 + bob, 3, 5, '#3c4a37'); oval(9, -28 + bob, 3, 5, '#3c4a37')
    oval(-17, -18 + bob, 5, 3, '#df9d87'); oval(17, -18 + bob, 5, 3, '#df9d87')
    text('ω', 0, -16 + bob, 16, '#546144')
    c.restore()
  }
  const drawPlayer = () => {
    const p = game.player, moving = Math.sin(p.step) * 4
    c.save(); c.translate(p.x, p.y)
    oval(0, 0, 25, 7, '#5366533b')
    if (p.invincible > 0 && Math.floor(time * 12) % 2) c.globalAlpha = .45
    c.scale(p.face, 1)
    box(-15, -20 + moving, 12, 20, '#425e6d', 4, '#354b50')
    box(4, -20 - moving, 12, 20, '#425e6d', 4, '#354b50')
    box(-18, -4 + moving, 18, 8, '#fbf0d5', 4, '#6c7464')
    box(3, -4 - moving, 19, 8, '#fbf0d5', 4, '#6c7464')
    box(-21, -49, 42, 33, '#edaa57', 10, '#896c43')
    box(-25, -44, 12, 23, '#6eae9d', 4, '#4f776d')
    box(-6, -47, 12, 26, '#fff1cb', 3)
    oval(-18, -53, 7, 9, '#efcda8', '#846747')
    oval(1, -66, 25, 25, '#ffe0b5', '#735a41')
    c.beginPath(); c.moveTo(-24, -66); c.quadraticCurveTo(-31, -103, 4, -98); c.quadraticCurveTo(31, -97, 27, -65); c.lineTo(16, -76); c.lineTo(6, -69); c.lineTo(1, -81); c.lineTo(-11, -70); c.closePath(); c.fillStyle = '#5a483c'; c.fill(); c.strokeStyle = '#493c34'; c.lineWidth = 2; c.stroke()
    box(-23, -91, 47, 10, '#86bba7', 4, '#527c6c')
    oval(17, -83, 8, 5, '#86bba7', '#527c6c')
    oval(-5, -65, 3, 4, '#463c33'); oval(12, -65, 3, 4, '#463c33')
    oval(-13, -56, 5, 3, '#eaa290'); oval(19, -56, 4, 3, '#eaa290')
    line(2, -54, 8, -54, '#a76b4d', 2)
    const swing = p.attack > 0
    c.save(); c.translate(23, -34); c.rotate(swing ? -1.1 : .2)
    box(0, -8, 9, 42, '#a17d50', 3, '#725539')
    box(-5, -40, 19, 42, '#f6e2ab', 8, '#aa8d56')
    line(0, -34, 0, -9, '#fff2d1', 3)
    c.restore()
    oval(22, -30, 8, 8, '#ffe0b5', '#896e4e')
    if (swing) {
      c.beginPath(); c.arc(22, -42, 78, -.9, .8); c.strokeStyle = '#fff8dbe6'; c.lineWidth = 12; c.stroke()
      text('휙!', 83, -63, 18, '#d98037')
    }
    c.restore()
  }
  const actors = [...game.enemies.map(enemy => ({ y: enemy.y, draw: () => drawEnemy(enemy) })), { y: game.player.y, draw: drawPlayer }]
  actors.sort((a, b) => a.y - b.y).forEach(actor => actor.draw())
  for (const particle of game.particles) {
    c.globalAlpha = Math.min(1, particle.life * 2)
    if (particle.text) text(particle.text, particle.x, particle.y, 20, particle.color)
    else { c.save(); c.translate(particle.x, particle.y); c.rotate(particle.life * 4); box(-3, -3, 6, 6, particle.color, 1); c.restore() }
  }
  c.globalAlpha = 1
  // Edge chevrons point to enemies that are outside the camera.
  for (const side of [-1, 1]) {
    const count = game.enemies.filter(enemy => side < 0 ? enemy.x < camera + 15 : enemy.x > camera + 1185).length
    if (count) {
      const x = camera + (side < 0 ? 28 : 1172)
      box(x - 22, 292, 44, 48, '#fff5db', 8, '#bb9363')
      text(side < 0 ? '‹' : '›', x, 309, 26, '#946b42'); text(String(count), x, 329, 12, '#946b42')
    }
  }
  c.restore()
}
