import './bath.css'
import './bath-layout.css'
import * as THREE from 'three'
import { AVATAR_OPTIONS, randomAvatar, BATH_ZONES, nearBathEntrance } from './bath-world'
import type { BathAvatar, BathPlayer, BathZone } from './bath-world'
import { applyBathPatch } from './bath-sync'
import { batchBathMeshes, disposeBathCharacter } from './bath-rendering'
import { createBathEffects, updateBathEffects, updateBathExtras } from './bath-effects'
import type { BathEffects } from './bath-effects'

document.title = '목욕탕'
document.body.className = 'bath-body'
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="bath-page">
    <div id="bath-scene" aria-label="함께 이용하는 3D 목욕탕"></div>
    <header class="bath-heading"><h1>목욕탕<span>♨</span></h1><span id="bath-count" aria-live="polite">0명</span></header>
    <div class="bath-notice" role="status" hidden></div>
    <section class="bath-facilities" aria-label="목욕 시설">
      ${Object.entries(BATH_ZONES).map(([key, zone], i) => `<article><span class="facility-icon" aria-hidden="true">${['♨', '☁', '🧼', '🚿', '⛲'][i]}</span><h2>${zone.name}</h2><button data-zone="${key}" disabled>뽀득뽀득</button></article>`).join('')}
    </section>
    <button id="bath-exit" hidden>나오기</button>
    <button id="bath-action" hidden></button>
    <div id="bath-joystick" role="group" aria-label="이동 조이스틱"><div class="joystick-cross">✥</div><div class="joystick-knob"></div></div>
    <div class="bath-keys" aria-label="방향키로 이동"><kbd>↑</kbd><div><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></div></div>
    <div class="bath-entry"><form id="bath-join"><span class="entry-icon" aria-hidden="true">♨</span><h2>목욕탕</h2><label for="bath-name">닉네임</label><input id="bath-name" name="nickname" maxlength="14" required autocomplete="off" placeholder="닉네임 입력"><div id="avatar-preview" aria-label="캐릭터 미리보기"></div><div id="avatar-options"></div><p id="bath-entry-error" role="status"></p><button type="submit">입장</button></form></div>
  </main>`

const sceneHost = document.querySelector<HTMLDivElement>('#bath-scene')!
const entry = document.querySelector<HTMLDivElement>('.bath-entry')!
const form = document.querySelector<HTMLFormElement>('#bath-join')!
const nameInput = document.querySelector<HTMLInputElement>('#bath-name')!
const joinButton = form.querySelector<HTMLButtonElement>('button[type=submit]')!
const entryError = document.querySelector<HTMLElement>('#bath-entry-error')!
const notice = document.querySelector<HTMLDivElement>('.bath-notice')!
const exitButton = document.querySelector<HTMLButtonElement>('#bath-exit')!
const actionButton = document.querySelector<HTMLButtonElement>('#bath-action')!
const zoneButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-zone]')]
const joystick = document.querySelector<HTMLDivElement>('#bath-joystick')!
const knob = joystick.querySelector<HTMLDivElement>('.joystick-knob')!
const countLabel = document.querySelector<HTMLElement>('#bath-count')!
const keyLabels = [...document.querySelectorAll<HTMLElement>('.bath-keys kbd')]
const keyNames: Record<string, string> = { '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight' }
const touchDevice = matchMedia('(pointer: coarse)').matches
let pixelRatio = Math.min(devicePixelRatio, touchDevice ? 1.25 : 1.5)

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
renderer.setPixelRatio(pixelRatio)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.08
sceneHost.append(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color('#cddfdd')
scene.fog = new THREE.Fog('#cddfdd', 35, 65)
const camera = new THREE.PerspectiveCamera(39, 1, .1, 100)
const hemi = new THREE.HemisphereLight('#fff6dd', '#708e94', 2.5)
scene.add(hemi)
const sun = new THREE.DirectionalLight('#fff1d0', 3.7)
sun.position.set(-7, 16, 9); sun.castShadow = true
sun.shadow.mapSize.set(touchDevice ? 1024 : 1536, touchDevice ? 1024 : 1536)
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: .1, far: 45 })
sun.shadow.normalBias = .035
scene.add(sun)
const fill = new THREE.DirectionalLight('#c7edff', 1.2); fill.position.set(8, 6, -6); scene.add(fill)

const materials = new Map<string, THREE.MeshStandardMaterial>()
const material = (color: string, roughness = .65, metalness = 0) => {
  const key = `${color}:${roughness}:${metalness}`
  let mat = materials.get(key)
  if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness, metalness }); materials.set(key, mat) }
  return mat
}
const unitBox = new THREE.BoxGeometry(1, 1, 1)
const unitSphere = new THREE.SphereGeometry(1, 20, 16)
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 24)
const sharedGeometry = new Set<THREE.BufferGeometry>([unitBox, unitSphere, unitCylinder])
const cream = material('#f7e8cc'), mint = material('#88c3b9'), grout = material('#c0cfbf'), wood = material('#c78e58'), darkWood = material('#85583b'), stone = material('#b5b4a0'), chrome = material('#cedee0', .18, .85)
function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
  const object = new THREE.Mesh(geometry, mat)
  object.position.set(x, y, z); object.castShadow = true; object.receiveShadow = true
  object.userData.bathOwnedGeometry = !sharedGeometry.has(geometry)
  parent.add(object); return object
}
function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
  const object = mesh(unitBox, mat, x, y, z, parent)
  object.scale.set(w, h, d); return object
}
function ball(rx: number, ry: number, rz: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) {
  const object = mesh(unitSphere, mat, x, y, z, parent)
  object.scale.set(rx, ry, rz); return object
}
function cylinder(r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
  const object = mesh(unitCylinder, mat, x, y, z, parent)
  object.scale.set(r, h, r); return object
}
function textSprite(text: string, foreground = '#4f625a', background = '#fff9e9', width = 2.5, translucent = false) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = background; ctx.globalAlpha = translucent ? .48 : .82
  ctx.beginPath(); ctx.roundRect(4, 4, 504, 120, 30); ctx.fill()
  ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = translucent ? .55 : .8; ctx.lineWidth = 3; ctx.stroke()
  ctx.globalAlpha = 1
  ctx.font = 'bold 48px "Malgun Gothic", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = foreground
  ctx.fillText(text, 256, 66, 470)
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }))
  sprite.scale.set(width, width / 4, 1); return sprite
}

// Small glazed tiles make one continuous, grouted bathhouse floor.
box(18.1, .45, 14.2, cream, 0, -.28, 0)
box(17.8, .04, 13.8, grout, 0, -.035, 0)
const tileGeometry = new THREE.BoxGeometry(.57, .035, .57)
const tiles = new THREE.InstancedMesh(tileGeometry, cream, 30 * 23)
const tileMatrix = new THREE.Matrix4(), tileColor = new THREE.Color()
for (let row = 0; row < 23; row++) for (let col = 0; col < 30; col++) {
  const index = row * 30 + col
  tileMatrix.makeTranslation((col - 14.5) * .59, 0, (row - 11) * .59)
  tiles.setMatrixAt(index, tileMatrix)
  tileColor.set(['#f4e8d3', '#e9e1c9', '#e7ebd7', '#edf0df'][(col * 13 + row * 7) % 4]!)
  tiles.setColorAt(index, tileColor)
}
tiles.receiveShadow = true; scene.add(tiles)
box(18, 1.1, .25, mint, 0, .5, -6.8)
box(.22, .7, 13.6, cream, -8.8, .3, 0); box(.22, .7, 13.6, cream, 8.8, .3, 0)
box(18, .12, .3, darkWood, 0, 1.1, -6.8)

// The exterior stays behind the play area: tiled walls and tall frosted arched windows.
box(18.7, 3.7, .3, cream, 0, 1.5, -7.15)
box(19, .18, .55, material('#799c8d'), 0, 3.42, -7.15)
box(19.3, .13, .7, material('#5d7b72'), 0, 3.57, -7.15)
const wallTileGeometry = new THREE.BoxGeometry(.56, .24, .035)
const wallTiles = new THREE.InstancedMesh(wallTileGeometry, cream, 32 * 13)
for (let row = 0; row < 13; row++) for (let col = 0; col < 32; col++) {
  const index = row * 32 + col
  tileMatrix.makeTranslation((col - 15.5) * .58, .05 + row * .255, -6.98)
  wallTiles.setMatrixAt(index, tileMatrix)
  tileColor.set(row === 3 || row === 4 ? '#96bcb3' : row % 2 ? '#e6e7d5' : '#f2ead8')
  wallTiles.setColorAt(index, tileColor)
}
wallTiles.receiveShadow = true; scene.add(wallTiles)
const windowGlass = material('#c3e0dc', .3)
const windowFrame = material('#f7ecd0', .45)
for (const centerX of [-5.7, 0, 5.7]) {
  const half = .94, bottom = 1.48, archBase = 2.25
  const shape = new THREE.Shape()
  shape.moveTo(-half, bottom); shape.lineTo(-half, archBase)
  shape.absarc(0, archBase, half, Math.PI, 0, true)
  shape.lineTo(half, bottom); shape.closePath()
  const pane = mesh(new THREE.ShapeGeometry(shape, 32), windowGlass, centerX, 0, -6.91)
  pane.castShadow = false
  const framePoints = [new THREE.Vector3(centerX - half, bottom, -6.84), new THREE.Vector3(centerX - half, archBase, -6.84)]
  for (let i = 1; i <= 24; i++) { const angle = Math.PI - i / 24 * Math.PI; framePoints.push(new THREE.Vector3(centerX + Math.cos(angle) * half, archBase + Math.sin(angle) * half, -6.84)) }
  framePoints.push(new THREE.Vector3(centerX + half, bottom, -6.84), new THREE.Vector3(centerX - half, bottom, -6.84))
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(framePoints), 64, .045, 6, false), windowFrame, 0, 0, 0)
  box(.045, 1.55, .05, windowFrame, centerX, 2.28, -6.83)
  box(1.83, .045, .05, windowFrame, centerX, 2.25, -6.83)
  box(2.12, .12, .3, material('#d1c7af', .4), centerX, 1.45, -6.83)
}
for (const side of [-1, 1]) {
  for (let i = 0; i < 8; i++) {
    const height = 3.2 - i * .35
    box(.22, height, 1.68, i % 2 ? cream : mint, side * 9.15, height / 2 - .2, -6.1 + i * 1.7)
    box(.3, .09, 1.69, windowFrame, side * 9.15, height - .16, -6.1 + i * 1.7)
  }
}

// Outdoor bath: stone surround, moving water and a tiny bamboo courtyard.
box(5.9, .44, 4.4, stone, -4.95, .15, -3.65)
box(5.25, .05, 3.8, material('#5dafa6'), -4.95, .39, -3.65)
for (let i = 0; i < 13; i++) {
  const x = -7.75 + i * .47
  box(.44, .28, .42, stone, x, .49, -1.56)
  box(.44, .28, .42, stone, x, .49, -5.72)
}
for (let i = 0; i < 8; i++) for (const x of [-7.85, -2.05]) box(.4, .28, .47, stone, x, .49, -5.4 + i * .5)
const waterGeometry = new THREE.PlaneGeometry(5.25, 3.8, 40, 30)
const waterMaterial = new THREE.MeshPhysicalMaterial({ color: '#65dbca', roughness: .19, metalness: .12, transparent: true, opacity: .78, clearcoat: 1 })
const water = new THREE.Mesh(waterGeometry, waterMaterial)
water.rotation.x = -Math.PI / 2; water.position.set(-4.95, .43, -3.65); water.receiveShadow = true; scene.add(water)
const waterBase = new Float32Array(waterGeometry.attributes.position!.array)
const rippleRings: THREE.Mesh[] = []
for (let i = 0; i < 5; i++) {
  const ring = mesh(new THREE.RingGeometry(.4, .415, 48), new THREE.MeshBasicMaterial({ color: '#d2fff0', transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false }), -6.8 + i * .85, .46, -3 + Math.sin(i * 2) * .9)
  ring.rotation.x = -Math.PI / 2; rippleRings.push(ring)
}
for (let i = 0; i < 12; i++) {
  const x = -7.8 + i * .48, z = -6.25 + Math.sin(i) * .13
  cylinder(.055, 1.8 + i % 3 * .35, material('#6b9c53'), x, 1, z)
  for (let j = 0; j < 3; j++) {
    const leaf = ball(.38, .06, .13, material('#709f60'), x + (j % 2 ? -.18 : .18), 1.25 + j * .35, z, scene)
    leaf.rotation.z = j % 2 ? -.5 : .5
  }
}
for (let i = 0; i < 5; i++) ball(.3 + i % 2 * .2, .24, .3, stone, -7.3 + i, .35, -6, scene)
const spout = cylinder(.08, .75, chrome, -7.1, .65, -4.7); spout.rotation.z = .3

// Wet sauna with cedar walls, benches, stove and a visible glass entrance.
box(5.6, .22, 4.55, darkWood, 4.65, .12, -3.65)
for (let i = 0; i < 23; i++) {
  box(.23, 2.5, .14, i % 2 ? wood : darkWood, 1.94 + i * .24, 1.37, -5.84)
  box(.23, .06, 4.3, wood, 1.94 + i * .24, .26, -3.63)
}
for (const x of [1.9, 7.45]) for (let i = 0; i < 8; i++) box(.16, .16, 4.35, wood, x, .4 + i * .25, -3.65)
box(4.7, .16, .8, wood, 4.7, .67, -4.5)
box(4.7, .16, .8, wood, 4.7, .67, -3.3)
for (const x of [2.7, 6.7]) for (const z of [-4.5, -3.3]) box(.13, .5, .6, darkWood, x, .4, z)
const glass = new THREE.MeshPhysicalMaterial({ color: '#b8ece8', roughness: .1, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide })
box(1.8, 2.3, .05, glass, 2.85, 1.35, -1.5); box(1.8, 2.3, .05, glass, 6.5, 1.35, -1.5)
for (const x of [1.9, 3.8, 5.5, 7.45]) box(.07, 3, .07, darkWood, x, 1.7, -1.5)
box(5.65, .12, .18, darkWood, 4.65, 3.2, -1.5)
cylinder(.39, .75, material('#556260', .5, .4), 6.75, .65, -5)
for (let i = 0; i < 7; i++) ball(.17, .12, .15, stone, 6.75 + Math.cos(i * 2) * .25, 1.04, -5 + Math.sin(i * 2) * .23, scene)
const warmLight = new THREE.PointLight('#ffbb65', 9, 7); warmLight.position.set(4.4, 2.8, -4.7); scene.add(warmLight)

// Scrubbing table, attendant and stacked towels.
const bedTop = material('#85c9a3')
box(1.55, .23, 2.35, bedTop, -5.6, .8, 3.3)
for (const x of [-6.15, -5.05]) for (const z of [2.4, 4.2]) cylinder(.07, .7, chrome, x, .38, z)
box(1.2, .13, .42, cream, -5.6, .98, 2.65)
box(.9, .65, .7, wood, -7.4, .34, 4.8)
for (let i = 0; i < 4; i++) box(.73, .13, .5, material(i % 2 ? '#fff6df' : '#b4e3dd'), -7.4, .74 + i * .13, 4.8)
const basin = cylinder(.32, .28, material('#f7c371'), -7.3, .25, 2.1)
basin.receiveShadow = true

// Three working shower booths.
for (let i = 0; i < 3; i++) {
  const x = 3.3 + i * 1.45
  box(1.4, .07, 2.1, mint, x, .08, 3.6)
  box(1.4, 2.6, .1, cream, x, 1.35, 2.55)
  if (i === 0) box(.07, 1.8, 2.1, glass, x - .72, 1, 3.6)
  box(.07, 1.8, 2.1, glass, x + .72, 1, 3.6)
  cylinder(.035, 2, chrome, x, 1.35, 2.67)
  const neck = cylinder(.035, .8, chrome, x, 2.32, 3.05); neck.rotation.x = Math.PI / 2
  const head = cylinder(.19, .05, chrome, x, 2.3, 3.45); head.rotation.x = -.2
  for (const offset of [-.2, .2]) { const tap = cylinder(.07, .07, chrome, x + offset, 1.05, 2.75); tap.rotation.x = Math.PI / 2 }
  box(.4, .035, .35, material('#667c7a', .5, .7), x, .14, 3.6)
}
for (const [key, definition] of Object.entries(BATH_ZONES)) {
  const sign = textSprite(definition.name, '#365b56', '#fffae9', key === 'scrub' ? 1.8 : 2.3, true)
  sign.position.set(definition.entrance.x, key === 'scrub' ? 1.6 : key === 'fountain' ? 3.2 : 2.8, key === 'fountain' ? .3 : key === 'shower' ? 2.5 : key === 'scrub' ? 4.5 : -5.8)
  scene.add(sign)
  const mat = new THREE.MeshBasicMaterial({ color: '#f8fff2', transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false })
  const marker = mesh(new THREE.RingGeometry(.32, .37, 40), mat, definition.entrance.x, .045, definition.entrance.z)
  marker.rotation.x = -Math.PI / 2
}
// A dry bench, baskets and rubber duck decorate the shared central aisle.
box(2.7, .14, .7, wood, 0, .6, 6.5)
for (const x of [-1, 1]) box(.13, .55, .5, darkWood, x, .3, 6.5)
for (let i = 0; i < 3; i++) cylinder(.25, .3, material('#e4ba7a'), -.7 + i * .7, .84, 6.5)
const duck = new THREE.Group(); scene.add(duck); duck.position.set(-3.2, .52, -4.4)
ball(.22, .16, .29, material('#ffd14b'), 0, 0, 0, duck); ball(.14, .15, .14, material('#ffd14b'), 0, .16, .14, duck)
box(.13, .05, .15, material('#fb943c'), 0, .14, .28, duck)
for (const x of [-.075, .075]) ball(.02, .025, .025, material('#343237'), x, .19, .25, duck)

// A round, marble-and-brass fountain bath anchors the central courtyard.
const fountainZ = BATH_ZONES.fountain.seat.z
const marble = material('#e8e0cb', .3), brass = material('#d7b66c', .28, .65)
cylinder(1.95, .32, marble, 0, .16, fountainZ)
cylinder(1.72, .08, material('#4bafa6'), 0, .36, fountainZ)
const fountainWater = cylinder(1.68, .035, waterMaterial, 0, .46, fountainZ)
fountainWater.castShadow = false
for (const radius of [1.8, 1.91]) {
  const rim = mesh(new THREE.TorusGeometry(radius, radius === 1.8 ? .14 : .045, 10, 72), radius === 1.8 ? marble : brass, 0, .45, fountainZ)
  rim.rotation.x = Math.PI / 2
}
cylinder(.34, .2, brass, 0, .58, fountainZ)
cylinder(.17, .92, marble, 0, 1.03, fountainZ)
const bowl = mesh(new THREE.CylinderGeometry(.62, .36, .18, 40), marble, 0, 1.52, fountainZ)
bowl.receiveShadow = true
cylinder(.58, .035, waterMaterial, 0, 1.62, fountainZ)
ball(.13, .15, .13, brass, 0, 1.7, fountainZ, scene)
const jetMaterial = new THREE.MeshPhysicalMaterial({ color: '#9be9f7', transparent: true, opacity: .72, roughness: .12, metalness: .12, depthWrite: false })
const jetPoint = (angle: number, t: number, target: THREE.Vector3) => target.set(Math.sin(angle) * t * 1.4, 1.73 + 2.4 * t - 3.65 * t * t, fountainZ + Math.cos(angle) * t * 1.4)
for (let ray = 0; ray < 8; ray++) {
  const angle = ray * Math.PI / 4
  const points = Array.from({ length: 25 }, (_, i) => jetPoint(angle, i / 24, new THREE.Vector3()))
  const stream = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, .024, 5, false), jetMaterial, 0, 0, 0)
  stream.castShadow = stream.receiveShadow = false
}
const fountainPositions = new Float32Array((touchDevice ? 80 : 160) * 3)
const fountainGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(fountainPositions, 3).setUsage(THREE.DynamicDrawUsage))
fountainGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, fountainZ), 2.8)
const fountainSpray = new THREE.Points(fountainGeometry, new THREE.PointsMaterial({ color: '#e7ffff', size: .055, transparent: true, opacity: .88, depthWrite: false }))
scene.add(fountainSpray)
const fountainRipples: THREE.Mesh[] = []
for (let i = 0; i < 4; i++) {
  const ripple = mesh(new THREE.RingGeometry(.7, .72, 64), new THREE.MeshBasicMaterial({ color: '#dcfff6', transparent: true, opacity: .4, side: THREE.DoubleSide, depthWrite: false }), 0, .49, fountainZ)
  ripple.rotation.x = -Math.PI / 2; ripple.castShadow = ripple.receiveShadow = false; fountainRipples.push(ripple)
}
// Washing stations, stools, dippers and open bath baskets sit outside the main paths.
for (let i = 0; i < 3; i++) {
  const x = -1.2 + i * 1.1, plastic = material(['#f2c781', '#a4d7d2', '#e8b4c3'][i]!)
  box(.95, .75, .38, mint, x, .38, -6.25)
  const tap = cylinder(.035, .25, chrome, x, .95, -6.02); tap.rotation.x = Math.PI / 2
  box(.24, .045, .06, chrome, x, 1.08, -6.12)
  mesh(new THREE.CylinderGeometry(.28, .21, .2, 24, 1, true), plastic, x, .22, -5.65)
  cylinder(.21, .035, plastic, x, .13, -5.65)
  box(.33, .06, .1, plastic, x + .3, .25, -5.65)
  box(.44, .12, .4, plastic, x, .4, -5.15)
  for (const side of [-1, 1]) box(.08, .32, .32, plastic, x + side * .16, .2, -5.15)
}
for (const [x, z, color] of [[-7.8, .3, '#b2d9cf'], [7.8, .6, '#f2c4ce'], [-2.7, 5.35, '#edc885']] as const) {
  const plastic = material(color)
  box(.75, .08, .48, plastic, x, .14, z)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) box(.035, .35, .045, plastic, x - .32 + i * .16, .32, z + side * .24)
    box(.045, .35, .48, plastic, x + side * .36, .32, z)
  }
  mesh(new THREE.TorusGeometry(.3, .025, 6, 20, Math.PI), plastic, x, .49, z)
  for (let i = 0; i < 3; i++) { cylinder(.07, .28, material(['#f5f5d9', '#8ac4bf', '#e69b80'][i]!), x - .22 + i * .2, .3, z); cylinder(.035, .05, chrome, x - .22 + i * .2, .47, z) }
}
const dynamicMeshes = new Set<THREE.Object3D>([water, ...rippleRings, ...fountainRipples])
batchBathMeshes(scene, dynamicMeshes)
// Static transforms never need to be recalculated during animation.
for (const object of scene.children) if (object instanceof THREE.Mesh && !dynamicMeshes.has(object)) { object.updateMatrix(); object.matrixAutoUpdate = false }

const steamCanvas = document.createElement('canvas'); steamCanvas.width = steamCanvas.height = 64
const steamCtx = steamCanvas.getContext('2d')!, gradient = steamCtx.createRadialGradient(32, 32, 0, 32, 32, 32)
gradient.addColorStop(0, '#ffffffc0'); gradient.addColorStop(.4, '#ffffff70'); gradient.addColorStop(1, '#ffffff00')
steamCtx.fillStyle = gradient; steamCtx.fillRect(0, 0, 64, 64)
const steamTexture = new THREE.CanvasTexture(steamCanvas)

type Character = { root: THREE.Group; body: THREE.Group; head: THREE.Group; arms: THREE.Group[]; legs: THREE.Group[]; label: THREE.Sprite; target: BathPlayer; phase: number; effects: BathEffects; faceMaterial: THREE.MeshStandardMaterial; baseSkin: THREE.Color }
const characters = new Map<string, Character>()
function makeCharacter(player: BathPlayer, npc = false): Character {
  const avatar: BathAvatar = player.avatar
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); scene.add(root)
  const skin = material(avatar.skin, .83), towel = material(avatar.towel, .95), accent = material(avatar.accent, 1), hair = material(avatar.hair)
  const faceMaterial = skin.clone(), baseSkin = skin.color.clone()
  // Short legs + round, oversized face: a two-head-tall toy silhouette.
  const legs: THREE.Group[] = [], arms: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * .14, .38, 0); body.add(leg)
    ball(.105, .2, .105, skin, 0, -.13, 0, leg); ball(.12, .065, .18, skin, 0, -.28, .065, leg); legs.push(leg)
  }
  ball(.28, .32, .19, skin, 0, .7, 0, body)
  cylinder(.3, .37, towel, 0, .46, 0, body)
  box(.15, .32, .025, accent, .12, .46, .282, body)
  if (avatar.pattern === 1) for (let i = 0; i < 4; i++) {
    const stripe = mesh(new THREE.CylinderGeometry(.303, .303, .018, 24, 1, true), accent, 0, .32 + i * .08, 0, body); stripe.castShadow = false
  }
  if (avatar.pattern === 2) for (let i = 0; i < 8; i++) ball(.025, .025, .013, accent, Math.sin(i * 2) * .24, .35 + i % 3 * .09, .18 + Math.cos(i * 2) * .05, body)
  const head = new THREE.Group(); head.position.y = 1.16; body.add(head)
  ball(.37, .37, .33, faceMaterial, 0, 0, 0, head)
  for (const side of [-1, 1]) {
    ball(.07, .105, .08, faceMaterial, side * .36, -.01, 0, head)
    ball(.047, .063, .025, material('#333333'), side * .13, .005, .307, head)
    ball(.015, .02, .008, accent, side * .142, .027, .329, head)
    ball(.071, .033, .012, material('#efaa9b'), side * .23, -.08, .263, head)
    const arm = new THREE.Group(); arm.position.set(side * .27, .87, 0); body.add(arm)
    ball(.09, .23, .09, skin, side * .05, -.16, .01, arm)
    ball(.095, .1, .095, skin, side * .05, -.34, .015, arm); arms.push(arm)
  }
  ball(.045, .045, .045, faceMaterial, 0, -.045, .335, head)
  const smile = mesh(new THREE.TorusGeometry(.065, .012, 6, 16, Math.PI), material('#a66a5c'), 0, -.1, .313, head); smile.rotation.z = Math.PI
  ball(.3, .14, .27, hair, 0, .26, -.03, head)
  if (!avatar.hairstyle || avatar.hairstyle === 'towel') {
  ball(.37, .13, .32, towel, 0, .31, -.015, head)
  for (const side of [-1, 1]) {
    const roll = cylinder(.105, .13, towel, side * .31, .32, 0, head); roll.rotation.x = Math.PI / 2
    const spiral = mesh(new THREE.TorusGeometry(.058, .012, 6, 20), accent, side * .31, .32, .075, head); spiral.castShadow = false
  }
  } else if (avatar.hairstyle === 'short') {
    for (let i = 0; i < 5; i++) ball(.075, .12, .075, hair, (i - 2) * .11, .22, .22, head)
  } else if (avatar.hairstyle === 'curly') {
    for (let i = 0; i < 12; i++) ball(.12, .12, .12, hair, Math.cos(i * Math.PI / 6) * .27, .25, Math.sin(i * Math.PI / 6) * .23, head)
  } else if (avatar.hairstyle === 'bun') {
    ball(.19, .18, .18, hair, 0, .45, -.09, head)
    cylinder(.14, .035, towel, 0, .36, -.09, head)
  }
  if (avatar.pattern === 3) {
    const ink = material('#344e58'), arm = arms[1]!
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5
      ball(.025, .034, .009, ink, .05 + Math.cos(angle) * .028, -.11 + Math.sin(angle) * .035, .096, arm)
    }
    ball(.015, .015, .01, accent, .05, -.11, .105, arm)
  }
  const label = textSprite(player.nickname, npc ? '#826039' : '#365f60', npc ? '#ffefd2' : '#fffff0', 1.55)
  label.position.y = 1.95; root.add(label)
  batchBathMeshes(root)
  const effects = createBathEffects(steamTexture, unitSphere, touchDevice); root.add(effects.root)
  return { root, body, head, arms, legs, label, target: player, phase: Math.random() * 8, effects, faceMaterial, baseSkin }
}
const selectedAvatar: BathAvatar = { ...randomAvatar(), hairstyle: 'towel' }
const optionHost = document.querySelector<HTMLDivElement>('#avatar-options')!
const optionLabels = { skin: '피부색', hairstyle: '머리 스타일', hair: '머리색', towel: '수건 색상', pattern: '의상' }
const styleLabels = ['양머리 수건', '짧은 머리', '곱슬머리', '올림머리']
const patternLabels = ['기본', '줄무늬', '도트', '꽃 타투']
optionHost.innerHTML = Object.entries(optionLabels).map(([key, label]) => {
  const values = AVATAR_OPTIONS[key as keyof typeof optionLabels]
  return '<fieldset><legend>' + label + '</legend><div class="avatar-choices">' + values.map((value, i) => {
    const color = typeof value === 'string' && value.startsWith('#')
    const text = key === 'hairstyle' ? styleLabels[i] : key === 'pattern' ? patternLabels[i] : label + ' ' + (i + 1)
    return '<label class="avatar-choice ' + (color ? 'avatar-swatch' : '') + '" ' + (color ? 'style="--swatch:' + value + '"' : '') + '><input type="radio" name="avatar-' + key + '" value="' + value + '" ' + (selectedAvatar[key as keyof BathAvatar] === value ? 'checked' : '') + '><span>' + text + '</span></label>'
  }).join('') + '</div></fieldset>'
}).join('')
const previewHost = document.querySelector<HTMLDivElement>('#avatar-preview')!
const previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
previewRenderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); previewRenderer.setSize(240, 180)
previewHost.append(previewRenderer.domElement)
const previewScene = new THREE.Scene()
previewScene.add(new THREE.HemisphereLight('#fff6dd', '#708e94', 3))
const previewLight = new THREE.DirectionalLight('#fff1d0', 3); previewLight.position.set(-3, 5, 5); previewScene.add(previewLight)
const previewCamera = new THREE.PerspectiveCamera(33, 240 / 180, .1, 20)
previewCamera.position.set(2, 1.7, 4); previewCamera.lookAt(0, .9, 0)
let previewCharacter: Character | undefined
function renderAvatarPreview() {
  if (previewCharacter) { previewCharacter.root.removeFromParent(); disposeBathCharacter(previewCharacter.root); previewCharacter.faceMaterial.dispose() }
  previewCharacter = makeCharacter({ id: 'preview', nickname: '', avatar: { ...selectedAvatar }, x: 0, z: 0, angle: 0, walking: false, zone: null, slot: 0, foam: 0, flipped: false, heat: 0, cooling: 0 })
  previewCharacter.label.visible = false
  previewScene.add(previewCharacter.root)
  previewRenderer.render(previewScene, previewCamera)
}
optionHost.addEventListener('change', event => {
  const input = event.target as HTMLInputElement
  const key = input.name.replace('avatar-', '')
  Object.assign(selectedAvatar, { [key]: key === 'pattern' ? Number(input.value) : input.value })
  renderAvatarPreview()
})
renderAvatarPreview()

const attendant = makeCharacter({ id: 'attendant', nickname: '세신사', avatar: { skin: '#efc099', towel: '#82b99e', accent: '#ffffe5', hair: '#3e3734', pattern: 1 }, x: -6.55, z: 3.2, angle: Math.PI / 2, walking: false, zone: null, slot: 0, foam: 0, flipped: false, heat: 0, cooling: 0 }, true)
attendant.root.position.set(-6.55, 0, 3.2); attendant.root.rotation.y = Math.PI / 2
ball(.14, .15, .075, material('#ebc177'), 0, -.33, .08, attendant.arms[0]!)

// Soft billboards for steam; shower water uses one lightweight point cloud.
const steam: { sprite: THREE.Sprite; x: number; z: number; offset: number; sauna: boolean }[] = []
for (let i = 0; i < 36; i++) {
  const sauna = i >= 16, x = sauna ? 2.5 + Math.random() * 4.3 : -7.2 + Math.random() * 4.5, z = sauna ? -5.2 + Math.random() * 3 : -5 + Math.random() * 2.9
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTexture, transparent: true, depthWrite: false, opacity: .25 }))
  sprite.scale.setScalar(1); scene.add(sprite); steam.push({ sprite, x, z, offset: Math.random(), sauna })
}
const dropsPerShower = touchDevice ? 50 : 90
const dropPositions = new Float32Array(3 * dropsPerShower * 3)
for (let i = 0; i < dropsPerShower * 3; i++) {
  const slot = Math.floor(i / dropsPerShower), j = i % dropsPerShower
  dropPositions[i * 3] = 3.3 + slot * 1.45 + Math.sin(j * 34) * .21
  dropPositions[i * 3 + 1] = -5
  dropPositions[i * 3 + 2] = 3.45 + Math.cos(j * 17) * .21
}
const dropsGeometry = new THREE.BufferGeometry(); dropsGeometry.setAttribute('position', new THREE.BufferAttribute(dropPositions, 3))
;(dropsGeometry.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
// Bounds cover the full animated stream, including positions populated after the first frame.
dropsGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(4.75, 1.2, 3.45), 3)
const drops = new THREE.Points(dropsGeometry, new THREE.PointsMaterial({ color: '#c2f8ff', size: .06, transparent: true, opacity: .85, depthWrite: false })); scene.add(drops)
const showerJets: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>[] = []
for (let slot = 0; slot < 3; slot++) {
  const lines = new Float32Array(14 * 6), x = 3.3 + slot * 1.45
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.399, radius = .12 + i % 3 * .04
    lines.set([x + Math.sin(angle) * radius * .6, 2.26, 3.45 + Math.cos(angle) * radius * .6, x + Math.sin(angle) * radius, .18, 3.45 + Math.cos(angle) * radius], i * 6)
  }
  const jet = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: '#64bddb', transparent: true, opacity: .6, depthWrite: false }))
  jet.visible = false; scene.add(jet); showerJets.push(jet)
}
const ownRing = mesh(new THREE.RingGeometry(.36, .4, 48), new THREE.MeshBasicMaterial({ color: '#f7cc6c', side: THREE.DoubleSide, transparent: true, opacity: .8, depthWrite: false }), 0, .05, 0)
ownRing.rotation.x = -Math.PI / 2; ownRing.visible = false

let socket: WebSocket | null = null, myId = '', joined = false, pendingJoin = false, joinTimeout = 0, noticeTimer = 0
const playerStates = new Map<string, BathPlayer>()
const showerSlots = new Set<number>()
let isScrubbing = false, saunaUsers = 0, saunaSteam = 0, displayedCount = -1
let actionHeld = false, lastActionSent = 0
const keys = new Set<string>()
let stickX = 0, stickZ = 0, joystickPointer: number | null = null
function showNotice(message: string) {
  notice.textContent = message; notice.hidden = false
  clearTimeout(noticeTimer); noticeTimer = window.setTimeout(() => { notice.hidden = true }, 3000)
}
function send(message: object) { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)) }
function setAction(pressed: boolean) {
  if (pressed && playerStates.get(myId)?.zone === 'sauna') { send({ type: 'cool' }); return }
  actionHeld = pressed; lastActionSent = performance.now()
  actionButton.classList.toggle('active', pressed)
  send({ type: 'action', pressed })
}
function clearInput() { keys.clear(); stickX = stickZ = 0; joystickPointer = null; knob.style.transform = ''; setAction(false); send({ type: 'input', x: 0, z: 0 }) }
function updatePlayers(players: BathPlayer[]) {
  if (displayedCount !== players.length) { countLabel.textContent = `${players.length}명`; displayedCount = players.length }
  showerSlots.clear(); isScrubbing = false; saunaUsers = 0
  const occupancy = { outdoor: 0, sauna: 0, scrub: 0, shower: 0, fountain: 0 }
  for (const player of players) {
    if (player.zone) occupancy[player.zone]++
    if (player.zone === 'shower') showerSlots.add(player.slot)
    if (player.zone === 'scrub') isScrubbing = true
    if (player.zone === 'sauna') saunaUsers++
  }
  const ids = new Set(players.map(player => player.id))
  for (const [id, character] of characters) if (!ids.has(id)) {
    scene.remove(character.root)
    disposeBathCharacter(character.root); character.faceMaterial.dispose(); characters.delete(id)
  }
  for (const player of players) {
    let character = characters.get(player.id)
    if (!character) { character = makeCharacter(player); character.root.position.set(player.x, 0, player.z); characters.set(player.id, character) }
    character.target = player
  }
  const me = players.find(player => player.id === myId)
  exitButton.hidden = !me?.zone
  actionButton.hidden = me?.zone !== 'shower' && me?.zone !== 'scrub' && me?.zone !== 'sauna'
  actionButton.disabled = me?.zone === 'sauna' && me.cooling > 0
  if (!actionButton.hidden) {
    const actionText = me?.zone === 'sauna' ? me.cooling > 0 ? '식히는 중…' : '식히기' : me?.zone === 'shower' ? 'SPACE · 거품 풍성하게' : 'SPACE · 몸 뒤집기'
    if (actionButton.textContent !== actionText) actionButton.textContent = actionText
  }
  zoneButtons.forEach(button => {
    const key = button.dataset.zone as BathZone, zone = BATH_ZONES[key]
    const near = !!me && nearBathEntrance(me, key)
    const occupied = occupancy[key]
    button.disabled = !joined || !!me?.zone || !near || occupied >= zone.capacity
    button.title = occupied >= zone.capacity ? '모든 자리가 사용 중입니다.' : !near ? key === 'shower' ? '샤워부스 앞쪽으로 이동해주세요.' : '입구 가까이 이동해주세요.' : `${zone.name} 이용`
    const text = me?.zone === key ? '이용 중' : '뽀득뽀득'
    if (button.textContent !== text) button.textContent = text
  })
}
form.addEventListener('submit', event => {
  event.preventDefault()
  const nickname = nameInput.value.trim()
  if (!nickname || pendingJoin) return
  pendingJoin = true; joinButton.disabled = true; joinButton.textContent = '입장 중…'; entryError.textContent = ''
  socket?.close(); myId = ''
  const connection = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/bath-socket`)
  socket = connection
  joinTimeout = window.setTimeout(() => { if (!joined && socket === connection) connection.close() }, 8000)
  connection.addEventListener('open', () => connection.send(JSON.stringify({ type: 'join', nickname, avatar: selectedAvatar })))
  connection.addEventListener('message', event => {
    if (socket !== connection) return
    try {
      const message = JSON.parse(event.data)
      if (message.type === 'welcome') {
        clearTimeout(joinTimeout); myId = message.id; joined = true; pendingJoin = false; entry.hidden = true; nameInput.blur(); clearInput()
      }
      if (message.type === 'welcome' && Array.isArray(message.players)) {
        playerStates.clear()
        for (const player of message.players) playerStates.set(player.id, player)
        updatePlayers([...playerStates.values()])
      } else if (message.type === 'patch') {
        applyBathPatch(playerStates, message)
        updatePlayers([...playerStates.values()])
      }
      if (message.type === 'error') {
        if (joined) showNotice(message.message)
        else { entryError.textContent = message.message; connection.close() }
      }
    } catch { /* The renderer waits for a valid snapshot. */ }
  })
  connection.addEventListener('close', () => {
    if (socket !== connection) return
    const wasJoined = joined
    clearTimeout(joinTimeout); joined = pendingJoin = false; clearInput(); myId = ''; ownRing.visible = false
    playerStates.clear(); updatePlayers([]); entry.hidden = false; joinButton.disabled = false; joinButton.textContent = '입장'
    entryError.textContent = wasJoined ? '연결이 끊어졌습니다. 다시 입장해주세요.' : '연결할 수 없습니다. 같은 네트워크의 실행 중인 목욕탕 주소로 접속해주세요.'
  })
  connection.addEventListener('error', () => connection.close())
})
zoneButtons.forEach(button => button.addEventListener('click', () => { clearInput(); send({ type: 'enter', zone: button.dataset.zone }) }))
exitButton.addEventListener('click', () => { clearInput(); send({ type: 'exit' }) })
actionButton.addEventListener('pointerdown', event => {
  if (!joined || event.button !== 0) return
  event.preventDefault(); actionButton.setPointerCapture(event.pointerId); setAction(true)
})
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) actionButton.addEventListener(type, () => { if (actionHeld) setAction(false) })
window.addEventListener('keydown', event => {
  if (joined && event.code === 'Space' && !(document.activeElement instanceof HTMLInputElement)) {
    if (actionButton.hidden) return
    event.preventDefault(); if (!event.repeat && !actionHeld) setAction(true)
    return
  }
  if (!joined || !event.key.startsWith('Arrow') || document.activeElement instanceof HTMLInputElement) return
  event.preventDefault(); keys.add(event.key)
})
window.addEventListener('keyup', event => { keys.delete(event.key); if (event.code === 'Space' && actionHeld) { event.preventDefault(); setAction(false) } })
window.addEventListener('blur', clearInput)
document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput() })
function moveStick(event: PointerEvent) {
  const rect = joystick.getBoundingClientRect(), dx = event.clientX - rect.left - rect.width / 2, dz = event.clientY - rect.top - rect.height / 2
  const length = Math.max(38, Math.hypot(dx, dz))
  stickX = dx / length; stickZ = dz / length
  knob.style.transform = `translate(${stickX * 34}px, ${stickZ * 34}px)`
}
joystick.addEventListener('pointerdown', event => {
  if (!joined || joystickPointer !== null) return
  event.preventDefault(); joystickPointer = event.pointerId; joystick.setPointerCapture(event.pointerId); moveStick(event)
})
joystick.addEventListener('pointermove', event => { if (event.pointerId === joystickPointer) moveStick(event) })
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) joystick.addEventListener(type, clearInput)
let lastInputX = 0, lastInputZ = 0, lastInputSent = 0
const inputTimer = window.setInterval(() => {
  if (!joined) return
  let x = stickX + Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))
  let z = stickZ + Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))
  const length = Math.max(1, Math.hypot(x, z)); x /= length; z /= length
  const now = performance.now()
  if (actionHeld && now - lastActionSent >= 240) { send({ type: 'action', pressed: true }); lastActionSent = now }
  if (x !== lastInputX || z !== lastInputZ || ((x !== 0 || z !== 0) && now - lastInputSent >= 240)) {
    send({ type: 'input', x, z }); lastInputX = x; lastInputZ = z; lastInputSent = now
  }
  keyLabels.forEach(key => key.classList.toggle('active', keys.has(keyNames[key.textContent!]!)))
}, 80)
window.addEventListener('pagehide', () => { clearInterval(inputTimer); socket?.close() })

function resize() {
  const width = sceneHost.clientWidth, height = sceneHost.clientHeight
  renderer.setSize(width, height); camera.aspect = width / height
  // Fit the complete floor on portrait devices as well as desktop screens.
  const distance = Math.max(26.5, 29 / camera.aspect)
  camera.position.set(0, distance * .67, distance * .78)
  camera.lookAt(0, 0, 0); camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize); resize()
let elapsed = 0, previousFrame = 0, previousShadow = -Infinity, frameId = 0
let slowFrames = 0, sampledFrames = 0
const jetPosition = new THREE.Vector3()
const hotFace = new THREE.Color('#ef6e68')
const frameInterval = touchDevice ? 1000 / 30 : 1000 / 60
function animate(now: number) {
  frameId = requestAnimationFrame(animate)
  if (now - previousFrame < frameInterval - 1) return
  const frameTime = previousFrame ? now - previousFrame : frameInterval
  const dt = Math.min(frameTime / 1000, .1); previousFrame = now; elapsed += dt
  if (++sampledFrames <= 120 && frameTime > frameInterval * 1.65) slowFrames++
  if (sampledFrames === 120) {
    if (slowFrames > 35 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - .25); renderer.setPixelRatio(pixelRatio) }
    sampledFrames = slowFrames = 0
  }
  const position = waterGeometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin(waterBase[i * 3]! * 3 + elapsed * 1.6) * .022 + Math.cos(waterBase[i * 3 + 1]! * 4 + elapsed) * .015)
  position.needsUpdate = true
  rippleRings.forEach((ring, i) => { const phase = (elapsed * .2 + i / 5) % 1; ring.scale.setScalar(.6 + phase * 1.5); (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * .22 })
  for (let i = 0; i < fountainPositions.length / 3; i++) {
    jetPoint(i % 8 * Math.PI / 4, (elapsed * .75 + Math.floor(i / 8) / (fountainPositions.length / 24)) % 1, jetPosition)
    fountainPositions[i * 3] = jetPosition.x; fountainPositions[i * 3 + 1] = jetPosition.y; fountainPositions[i * 3 + 2] = jetPosition.z
  }
  fountainGeometry.attributes.position!.needsUpdate = true
  fountainRipples.forEach((ring, i) => { const phase = (elapsed * .4 + i / 4) % 1; ring.scale.setScalar(.75 + phase * 1.55); (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * .4 })
  duck.position.y = .61 + Math.sin(elapsed * 1.5) * .025; duck.rotation.z = Math.sin(elapsed * .8) * .07
  saunaSteam = THREE.MathUtils.lerp(saunaSteam, saunaUsers > 0 ? 1 : 0, 1 - Math.exp(-dt * 2))
  for (const cloud of steam) {
    cloud.sprite.visible = !cloud.sauna || saunaSteam > .01
    if (!cloud.sprite.visible) continue
    const phase = (cloud.offset + elapsed * (cloud.sauna ? .15 : .09)) % 1
    cloud.sprite.position.set(cloud.x + Math.sin(elapsed + cloud.offset * 9) * .2, .55 + phase * 2.6, cloud.z)
    cloud.sprite.scale.setScalar(.55 + phase * 1.5)
    cloud.sprite.material.opacity = Math.sin(phase * Math.PI) * (cloud.sauna ? .68 * saunaSteam : .09)
  }
  drops.visible = showerSlots.size > 0
  showerJets.forEach((jet, slot) => { jet.visible = showerSlots.has(slot); if (jet.visible) jet.material.opacity = .5 + Math.sin(elapsed * 11 + slot) * .1 })
  if (drops.visible) for (let i = 0; i < dropsPerShower * 3; i++) {
    const slot = Math.floor(i / dropsPerShower), j = i % dropsPerShower
    dropPositions[i * 3 + 1] = showerSlots.has(slot) ? 2.26 - ((elapsed * 1.5 + j / dropsPerShower) % 1) * 2.1 : -5
  }
  if (drops.visible) dropsGeometry.attributes.position!.needsUpdate = true
  for (const [id, character] of characters) {
    const p = character.target, active = p.zone, walking = p.walking, wave = elapsed * 9 + character.phase
    const swimming = active === 'outdoor' && walking
    const blend = 1 - Math.exp(-dt * 14)
    character.root.position.x = THREE.MathUtils.lerp(character.root.position.x, p.x, blend)
    character.root.position.z = THREE.MathUtils.lerp(character.root.position.z, p.z, blend)
    const hotBath = active === 'outdoor' || active === 'fountain'
    const y = swimming ? .28 : hotBath ? .13 : active === 'sauna' ? .43 : active === 'scrub' ? 1.27 : .08
    character.root.position.y = THREE.MathUtils.lerp(character.root.position.y, y, blend)
    const desiredAngle = swimming ? p.angle + Math.PI : active === 'scrub' || active === 'shower' ? 0 : p.angle
    character.root.rotation.y += Math.atan2(Math.sin(desiredAngle - character.root.rotation.y), Math.cos(desiredAngle - character.root.rotation.y)) * blend
    character.body.rotation.x = THREE.MathUtils.lerp(character.body.rotation.x, swimming ? -1.05 : active === 'scrub' ? -Math.PI / 2 : 0, blend)
    character.body.rotation.y = THREE.MathUtils.lerp(character.body.rotation.y, active === 'scrub' && p.flipped ? Math.PI : 0, 1 - Math.exp(-dt * 7))
    character.body.position.z = THREE.MathUtils.lerp(character.body.position.z, active === 'scrub' ? .7 : 0, blend)
    character.body.position.y = swimming ? .12 + Math.sin(wave) * .035 : walking ? Math.sin(wave * 2) * .025 : Math.sin(elapsed * 2 + character.phase) * .012
    character.body.scale.setScalar(THREE.MathUtils.lerp(character.body.scale.x, swimming ? .85 : 1, blend))
    character.head.rotation.x = swimming ? .25 : 0
    character.faceMaterial.color.copy(character.baseSkin).lerp(hotFace, p.heat ?? 0)
    character.head.rotation.y = Math.sin(elapsed * .8 + character.phase) * .06
    character.legs.forEach((leg, i) => { leg.rotation.x = swimming ? Math.sin(wave * 1.5 + i * Math.PI) * .65 : walking ? Math.sin(wave + i * Math.PI) * .5 : active === 'sauna' ? -1.1 : 0 })
    character.arms.forEach((arm, i) => { arm.rotation.x = swimming ? Math.sin(wave + i * Math.PI) * 1.1 - .8 : walking ? -Math.sin(wave + i * Math.PI) * .35 : active === 'shower' ? -.85 + Math.sin(elapsed * 5 + i) * .2 : hotBath ? -.4 : 0; arm.rotation.z = swimming ? (i === 0 ? -.8 : .8) : hotBath ? (i === 0 ? -.55 : .55) : 0 })
    updateBathEffects(character.effects, hotBath, active === 'shower' ? p.foam ?? .12 : 0, elapsed, dt, character.phase)
    character.body.visible = !(active === 'shower' && character.effects.fullness > .94)
    updateBathExtras(character.effects, p.cooling ?? 0, active === 'scrub', swimming, elapsed)
    character.label.position.y = active === 'scrub' ? 1.6 : 1.95
    if (id === myId) { ownRing.visible = !active; ownRing.position.set(character.root.position.x, .055, character.root.position.z) }
  }
  attendant.arms[0]!.rotation.x = isScrubbing ? -1.35 + Math.sin(elapsed * 13) * .38 : -.15
  attendant.arms[1]!.rotation.x = isScrubbing ? -1.05 + Math.sin(elapsed * 13 + Math.PI) * .25 : 0
  attendant.arms.forEach(arm => { arm.scale.y = isScrubbing ? 1.4 : 1; arm.position.y = isScrubbing ? 1.38 : .87 })
  attendant.body.rotation.z = isScrubbing ? -.2 + Math.sin(elapsed * 13) * .035 : 0
  attendant.root.position.x = isScrubbing ? -6.45 : -6.55
  attendant.root.position.z = 3.2 + (isScrubbing ? Math.sin(elapsed * 3) * .22 : 0)
  if (now - previousShadow >= 1000 / 15) { renderer.shadowMap.needsUpdate = true; previousShadow = now }
  renderer.render(scene, camera)
}
function resumeAnimation() {
  cancelAnimationFrame(frameId)
  if (document.hidden) return
  previousFrame = 0; previousShadow = -Infinity
  frameId = requestAnimationFrame(animate)
}
document.addEventListener('visibilitychange', resumeAnimation)
resumeAnimation()
