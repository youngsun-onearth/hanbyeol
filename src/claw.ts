import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ClawMachine, CHUTE } from './claw-machine'
import type { ToyState, ClawPhase } from './claw-machine'
import { createToyPile, PrizeBook } from './claw-prizes'
import type { PrizeRecord } from './claw-prizes'
import './claw.css'

document.title = '인형뽑기'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#6250ef')
document.querySelector('meta[name="description"]')?.setAttribute('content', '방향키와 스페이스 바로 조작하는 3차원 인형뽑기.')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="claw-page" aria-label="3차원 인형뽑기">
  <div id="claw-viewport"></div>
  <button id="claw-prizes" type="button">Prizes <span id="claw-prize-count">0</span></button>
  <div class="claw-controls" aria-label="집게 조작">
    <div class="claw-pad"><button data-direction="up" aria-label="뒤로 이동, 위쪽 방향키" title="뒤로">↑</button><button data-direction="left" aria-label="왼쪽 이동" title="왼쪽">←</button><span aria-hidden="true">✥</span><button data-direction="right" aria-label="오른쪽 이동" title="오른쪽">→</button><button data-direction="down" aria-label="앞으로 이동, 아래쪽 방향키" title="앞으로">↓</button></div>
    <button id="claw-drop" aria-label="집게 내리기, 스페이스 바" title="집게 내리기 · Space"><span>⤓</span><small>SPACE</small></button>
  </div>
  <div id="prize-reveal" hidden aria-label="획득한 인형 확대 보기"><div class="reveal-halo"></div><div id="prize-reveal-model"></div></div>
  <dialog id="prizes-dialog" aria-labelledby="prizes-title"><header><h2 id="prizes-title">Prizes</h2><button id="prizes-close" type="button" aria-label="목록 닫기">×</button></header><div class="prizes-layout"><ul id="prizes-list"></ul><section id="prize-detail" hidden><div id="prize-viewer" aria-label="드래그로 회전할 수 있는 인형 3D 보기"></div><h3 id="prize-name"></h3></section></div></dialog>
  <div id="claw-status" class="claw-sr" role="status" aria-live="polite"></div>
</main>`

function buildClawPage() {
  const viewport = document.querySelector<HTMLDivElement>('#claw-viewport')!
  const status = document.querySelector<HTMLDivElement>('#claw-status')!
  const dropButton = document.querySelector<HTMLButtonElement>('#claw-drop')!
  const prizesButton = document.querySelector<HTMLButtonElement>('#claw-prizes')!
  const prizeCount = document.querySelector<HTMLSpanElement>('#claw-prize-count')!
  const prizesDialog = document.querySelector<HTMLDialogElement>('#prizes-dialog')!
  const prizeList = document.querySelector<HTMLUListElement>('#prizes-list')!
  const reveal = document.querySelector<HTMLDivElement>('#prize-reveal')!
  const revealHost = document.querySelector<HTMLDivElement>('#prize-reveal-model')!
  const detail = document.querySelector<HTMLElement>('#prize-detail')!
  const detailHost = document.querySelector<HTMLDivElement>('#prize-viewer')!
  const detailName = document.querySelector<HTMLHeadingElement>('#prize-name')!
  const directionButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-direction]')]
  let renderer: THREE.WebGLRenderer
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) }
  catch { viewport.innerHTML = '<p class="claw-error">이 기기에서 3D 화면을 열 수 없습니다.</p>'; dropButton.disabled = true; directionButtons.forEach(button => button.disabled = true); return }
  viewport.append(renderer.domElement)
  renderer.domElement.setAttribute('aria-label', '유리창과 분홍색 프레임, 금속 집게와 여러 봉제인형이 있는 인형뽑기 기계')
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .95
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#6250ef'); scene.environmentIntensity = .75
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 70)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0, 3.1, 0); controls.enablePan = false; controls.enableDamping = true
  controls.minPolarAngle = .8; controls.maxPolarAngle = 1.55; controls.minAzimuthAngle = -.85; controls.maxAzimuthAngle = .85
  const pmrem = new THREE.PMREMGenerator(renderer), environment = new RoomEnvironment()
  const env = pmrem.fromScene(environment, .04)
  scene.environment = env.texture; environment.dispose(); pmrem.dispose()
  scene.add(new THREE.HemisphereLight('#fff4fb', '#8078a3', 1.25))
  const key = new THREE.DirectionalLight('#fff8ed', 2.6); key.position.set(-4, 9, 7); key.castShadow = true
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 7; key.shadow.camera.bottom = -3
  key.shadow.normalBias = .025; key.shadow.bias = -.0001; key.shadow.radius = 4; scene.add(key)
  const fill = new THREE.DirectionalLight('#a9c9ff', 1.1); fill.position.set(5, 6, -4); scene.add(fill)
  const inside = new THREE.PointLight('#fff0f8', 5, 8, 2); inside.position.set(0, 5.5, .5); scene.add(inside)
  const cabinet = new THREE.Group(); scene.add(cabinet)
  const pink = new THREE.MeshPhysicalMaterial({ color: '#ff087f', metalness: .12, roughness: .28, clearcoat: .95, clearcoatRoughness: .2 })
  const darkPink = new THREE.MeshPhysicalMaterial({ color: '#c80061', metalness: .18, roughness: .3, clearcoat: .8 })
  const chrome = new THREE.MeshPhysicalMaterial({ color: '#dce3e9', metalness: 1, roughness: .19, clearcoat: .4 })
  const blackMetal = new THREE.MeshStandardMaterial({ color: '#282c35', metalness: .7, roughness: .32 })
  const whitePlastic = new THREE.MeshStandardMaterial({ color: '#fff1ef', roughness: .6 })
  const lamp = new THREE.MeshStandardMaterial({ color: '#c4fff5', emissive: '#53ffdc', emissiveIntensity: 1.4, roughness: .2 })
  const floorMat = new THREE.ShadowMaterial({ color: '#514362', opacity: .22 })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z); object.castShadow = true; object.receiveShadow = true; parent.add(object); return object
  }
  function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = cabinet, radius = .04) {
    return mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 4, h / 4, d / 4)), material, parent, x, y, z)
  }
  function cylinder(r: number, h: number, material: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) { return mesh(new THREE.CylinderGeometry(r, r, h, 24), material, parent, x, y, z) }
  const ballGeometry = new THREE.SphereGeometry(1, 20, 16)
  function ball(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) { const object = mesh(ballGeometry, material, parent, x, y, z); object.scale.set(sx, sy, sz); return object }
  function roundedPath(x: number, y: number, w: number, h: number, r: number) {
    const path = new THREE.Path(); path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r); path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h); path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r); path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y); return path
  }
  // The front panel has a real opening; delivered dolls can travel through it.
  const front = new THREE.Shape(); front.moveTo(-2.3, .18); front.lineTo(2.3, .18); front.lineTo(2.3, 1.55); front.lineTo(-2.3, 1.55); front.closePath()
  front.holes.push(roundedPath(-2.02, .3, 1.38, .8, .09))
  mesh(new THREE.ExtrudeGeometry(front, { depth: .14, bevelEnabled: true, bevelSize: .045, bevelThickness: .035, bevelSegments: 3 }), pink, cabinet, 0, 0, 1.57)
  box(4.6, .18, 3.5, darkPink, 0, .18, 0)
  box(.18, 1.35, 3.4, pink, -2.22, .88, 0); box(.18, 1.35, 3.4, pink, 2.22, .88, 0)
  box(4.4, 1.35, .16, pink, 0, .88, -1.65)
  const bottomTray = box(1.55, .12, 1.0, darkPink, CHUTE.x, .29, 1.97)
  bottomTray.receiveShadow = true
  box(.08, .25, .9, pink, -2.09, .41, 2.02); box(.08, .25, .9, pink, -.59, .41, 2.02)
  box(1.55, .14, .09, pink, CHUTE.x, .34, 2.47)
  const door = box(1.3, .7, .025, new THREE.MeshPhysicalMaterial({ color: '#f8edff', metalness: .05, roughness: .13, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false }), CHUTE.x, .72, 1.76)
  door.castShadow = false
  for (const x of [-1.85, -.82]) cylinder(.035, .09, chrome, cabinet, x, 1.11, 1.76).rotation.z = Math.PI / 2
  // A cutout in the floor leaves a physical opening for the prize chute.
  const bedMaterial = new THREE.MeshStandardMaterial({ color: '#f82e9c', roughness: .95 })
  const bedShape = new THREE.Shape(); bedShape.moveTo(-2, -1.5); bedShape.lineTo(2, -1.5); bedShape.lineTo(2, 1.5); bedShape.lineTo(-2, 1.5); bedShape.closePath()
  bedShape.holes.push(roundedPath(-1.92, -1.45, 1.15, .93, .04))
  const bed = mesh(new THREE.ExtrudeGeometry(bedShape, { depth: .15, bevelEnabled: false }), bedMaterial, cabinet, 0, 1.61, 0)
  bed.rotation.x = -Math.PI / 2
  for (const x of [-1.89, -.79]) box(.075, .38, .94, pink, x, 1.94, 1.0)
  box(1.16, .38, .075, pink, -1.34, 1.94, .56)
  const chuteDark = new THREE.MeshStandardMaterial({ color: '#63324e', roughness: .75 })
  box(1.05, .9, .04, chuteDark, -1.34, 1.16, .57)
  // Four enamel posts and glass panes surround the toy bed.
  for (const x of [-2.08, 2.08]) for (const z of [-1.49, 1.49]) {
    box(.15, 4.25, .15, pink, x, 3.83, z)
    box(.04, 4.08, .035, chrome, x + (x < 0 ? .084 : -.084), 3.82, z)
  }
  for (const z of [-1.58, 1.58]) box(4.42, .24, .12, pink, 0, 1.61, z)
  for (const x of [-2.15, 2.15]) box(.12, .24, 3.2, pink, x, 1.61, 0)
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#d9edff', metalness: .05, roughness: .06, transparent: true, opacity: .075, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
  for (const x of [-2.06, 2.06]) { const pane = box(.018, 3.94, 2.92, glassMat, x, 3.81, 0, cabinet, .001); pane.castShadow = false; pane.receiveShadow = false }
  for (const z of [-1.47, 1.47]) { const pane = box(4.05, 3.94, .018, glassMat, 0, 3.81, z, cabinet, .001); pane.castShadow = false; pane.receiveShadow = false }
  const reflection = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .16, depthWrite: false })
  const streak = box(.022, 2.85, .006, reflection, 1.87, 4.0, 1.49, cabinet, .001); streak.castShadow = false
  box(4.55, .35, 3.4, pink, 0, 5.98, 0)
  for (const x of [-1.86, 1.86]) box(.035, .04, 2.7, lamp, x, 5.77, 0)
  box(3.7, .03, .045, lamp, 0, 5.78, -1.22)
  const canopy = new THREE.Shape(); canopy.moveTo(-2.35, 5.9); canopy.lineTo(-2.35, 6.36)
  for (let i = 0; i < 8; i++) canopy.absarc(-2.35 + (i + .5) * .5875, 6.36, .29375, Math.PI, 0, true)
  canopy.lineTo(2.35, 5.9); canopy.closePath()
  mesh(new THREE.ExtrudeGeometry(canopy, { depth: .22, bevelEnabled: true, bevelSize: .045, bevelThickness: .04, bevelSegments: 3, curveSegments: 12 }), pink, cabinet, 0, 0, 1.46)
  const signMat = new THREE.MeshPhysicalMaterial({ color: '#b72b68', roughness: .22, clearcoat: 1, emissive: '#70143b', emissiveIntensity: .25 })
  box(1.12, .31, .06, signMat, 0, 6.22, 1.73, cabinet, .12)
  const heartShape = new THREE.Shape(); heartShape.moveTo(0, -.2); heartShape.bezierCurveTo(-.48, .08, -.24, .4, 0, .19); heartShape.bezierCurveTo(.24, .4, .48, .08, 0, -.2)
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: .12, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 3 })
  const logo = mesh(heartGeo, new THREE.MeshPhysicalMaterial({ color: '#ffd5df', metalness: .25, roughness: .22, emissive: '#f99cc9', emissiveIntensity: .4 }), cabinet, 0, 6.2, 1.78); logo.scale.setScalar(.5)
  // A sloping control deck, two joysticks and glossy buttons match the pink reference.
  const deck = box(4.5, .18, .83, pink, 0, 1.43, 1.85); deck.rotation.x = .13
  for (const x of [-.35, .25]) {
    box(.37, .03, .11, blackMetal, x, 1.55, 1.96)
    cylinder(.033, .24, chrome, cabinet, x, 1.68, 1.96)
    ball(cabinet, darkPink, x, 1.83, 1.96, .115)
  }
  const buttonPink = cylinder(.18, .09, pink, cabinet, .98, 1.6, 2.01)
  const buttonYellow = cylinder(.19, .09, new THREE.MeshPhysicalMaterial({ color: '#ffe65a', roughness: .24, clearcoat: 1 }), cabinet, 1.62, 1.6, 2.01)
  box(.04, .34, .025, blackMetal, -1.3, 1.46, 2.28)
  for (const x of [-1.96, 1.96]) for (const z of [-1.3, 1.3]) cylinder(.11, .14, blackMetal, cabinet, x, .11, z)
  // Gantry and cable suspension are separate moving mechanical assemblies.
  for (const x of [-1.78, 1.78]) box(.07, .09, 2.7, chrome, x, 5.6, 0)
  const gantry = new THREE.Group(); cabinet.add(gantry)
  box(3.65, .12, .15, chrome, 0, 5.58, 0, gantry)
  const trolley = box(.42, .21, .35, chrome, 0, 5.42, 0)
  const cable = new THREE.Group(); cable.position.y = 5.36; cabinet.add(cable)
  const wire = cylinder(.016, 1, new THREE.MeshStandardMaterial({ color: '#c9426c', roughness: .65 }), cable)
  let coilLength = -1
  const spring = mesh(new THREE.BufferGeometry(), blackMetal, cable)
  const claw = new THREE.Group(); cabinet.add(claw)
  cylinder(.16, .38, chrome, claw, 0, .08)
  cylinder(.19, .08, chrome, claw, 0, -.15)
  cylinder(.115, .17, chrome, claw, 0, .34)
  const fingers: THREE.Group[] = []
  for (let i = 0; i < 3; i++) {
    const radial = new THREE.Group(); radial.rotation.y = i * Math.PI * 2 / 3; claw.add(radial)
    const pivot = new THREE.Group(); pivot.position.set(.09, -.16, 0); radial.add(pivot); fingers.push(pivot)
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.19, -.19, 0), new THREE.Vector3(.36, -.52, 0), new THREE.Vector3(.28, -.77, 0), new THREE.Vector3(.13, -.88, 0)])
    mesh(new THREE.TubeGeometry(curve, 28, .028, 7, false), chrome, pivot)
    const joint = cylinder(.052, .10, chrome, pivot, .15, -.23); joint.rotation.x = Math.PI / 2
    const tip = ball(pivot, chrome, .13, -.88, 0, .035, .065, .032); tip.rotation.z = -.4
    const brace = box(.045, .36, .035, chrome, .1, -.02, 0, pivot, .01); brace.rotation.z = .32
  }
  // Shared woven bump texture, rounded silhouettes and glossy bead eyes form the plush toys.
  const fabricCanvas = document.createElement('canvas'); fabricCanvas.width = fabricCanvas.height = 256
  const fabric = fabricCanvas.getContext('2d')!; fabric.fillStyle = '#f5f5f5'; fabric.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 11000; i++) {
    const value = 165 + Math.floor(Math.random() * 90); fabric.strokeStyle = `rgba(${value},${value},${value},.55)`; fabric.lineWidth = .6
    const x = Math.random() * 256, y = Math.random() * 256
    fabric.beginPath(); fabric.moveTo(x, y); fabric.lineTo(x + Math.random() * 2, y + 1 + Math.random() * 3); fabric.stroke()
  }
  const fabricTexture = new THREE.CanvasTexture(fabricCanvas); fabricTexture.wrapS = fabricTexture.wrapT = THREE.RepeatWrapping; fabricTexture.repeat.set(3, 3)
  const plushMaterials = new Map<string, THREE.MeshPhysicalMaterial>()
  function plushMaterial(color: string) {
    if (!plushMaterials.has(color)) plushMaterials.set(color, new THREE.MeshPhysicalMaterial({ color, roughness: .96, metalness: 0, bumpMap: fabricTexture, bumpScale: .018, sheen: .65, sheenRoughness: .85, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), .25) }))
    return plushMaterials.get(color)!
  }
  const cream = plushMaterial('#fff0dc')
  const eyeMaterial = new THREE.MeshPhysicalMaterial({ color: '#171522', roughness: .12, clearcoat: 1 })
  const mouthMaterial = new THREE.MeshStandardMaterial({ color: '#654256', roughness: .8 })
  const toyMeshes = new Map<number, { group: THREE.Group; rotation: THREE.Euler }>()
  const toyStates: ToyState[] = []
  const toySpecs = createToyPile()
  const plushTemplates = new Map<string, THREE.Group>()
  function bakePlush(group: THREE.Group) {
    group.updateMatrixWorld(true)
    const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
    group.traverse(part => {
      if (!(part instanceof THREE.Mesh) || Array.isArray(part.material)) return
      let geometry = part.geometry.clone()
      geometry.applyMatrix4(part.matrixWorld)
      if (geometry.index) { const expanded = geometry.toNonIndexed(); geometry.dispose(); geometry = expanded }
      const pieces = buckets.get(part.material) ?? []
      pieces.push(geometry); buckets.set(part.material, pieces)
    })
    const result = new THREE.Group()
    for (const [material, pieces] of buckets) {
      const geometry = mergeGeometries(pieces, false)
      if (geometry) mesh(geometry, material, result)
      pieces.forEach(piece => piece.dispose())
    }
    return result
  }
  function makePlush(kind: string, color: string) {
    const cacheKey = `${kind}:${color}`
    if (plushTemplates.has(cacheKey)) return plushTemplates.get(cacheKey)!.clone(true)
    const group = new THREE.Group(), material = plushMaterial(color)
    if (kind === 'heart') { const heart = mesh(heartGeo, material, group, 0, .05, -.1); heart.scale.setScalar(1.15) }
    else if (kind === 'star') {
      const shape = new THREE.Shape()
      for (let i = 0; i < 10; i++) { const angle = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .2 : .42; const x = Math.cos(angle) * r, y = Math.sin(angle) * r; if (!i) shape.moveTo(x, y); else shape.lineTo(x, y) }
      shape.closePath(); mesh(new THREE.ExtrudeGeometry(shape, { depth: .19, bevelEnabled: true, bevelSize: .055, bevelThickness: .055, bevelSegments: 3 }), material, group, 0, .05, -.12)
    } else if (kind === 'octopus') {
      ball(group, material, 0, .17, 0, .3, .32, .27)
      for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; ball(group, material, Math.cos(a) * .25, -.15, Math.sin(a) * .23, .12, .14, .16) }
    } else {
      ball(group, material, 0, -.07, 0, .27, .32, .22)
      ball(group, cream, 0, -.07, .19, .15, .19, .055)
      ball(group, material, 0, .27, .015, kind === 'frog' ? .33 : .28, .25, .24)
      for (const sign of [-1, 1]) {
        ball(group, material, sign * .25, -.04, .01, .12, .19, .12).rotation.z = -sign * .4
        ball(group, material, sign * .15, -.32, .10, .135, .105, .17)
        if (kind === 'bear') { ball(group, material, sign * .2, .46, 0, .105, .12, .08); ball(group, cream, sign * .2, .46, .065, .055, .067, .018) }
        if (kind === 'bunny') { ball(group, material, sign * .13, .64, 0, .075, .26, .065).rotation.z = -sign * .13; ball(group, plushMaterial('#f3b0bf'), sign * .13, .65, .051, .037, .18, .017) }
        if (kind === 'cat') { const ear = mesh(new THREE.ConeGeometry(.12, .25, 3), material, group, sign * .18, .52, 0); ear.rotation.z = -sign * .24; ear.rotation.y = .5 }
        if (kind === 'frog') ball(group, material, sign * .18, .48, .04, .11)
      }
      if (kind === 'duck') { ball(group, plushMaterial('#ef9a41'), 0, .19, .25, .13, .055, .17); ball(group, material, 0, .48, -.01, .09, .13, .075) }
      else if (kind !== 'frog') { ball(group, cream, 0, .19, .23, .12, .08, .05); ball(group, mouthMaterial, 0, .23, .278, .034, .026, .022) }
    }
    const faceY = kind === 'heart' || kind === 'star' ? .06 : kind === 'frog' ? .46 : kind === 'octopus' ? .21 : .31
    const faceZ = kind === 'heart' || kind === 'star' ? .17 : .24
    for (const sign of [-1, 1]) {
      const ex = kind === 'frog' ? sign * .18 : sign * .1
      ball(group, eyeMaterial, ex, faceY, faceZ, .027, .034, .02)
      ball(group, whitePlastic, ex - .008, faceY + .012, faceZ + .018, .008)
    }
    if (kind === 'heart' || kind === 'star' || kind === 'octopus' || kind === 'frog') {
      const smileCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-.045, faceY - .06, faceZ), new THREE.Vector3(0, faceY - .075, faceZ + .006), new THREE.Vector3(.045, faceY - .06, faceZ)])
      mesh(new THREE.TubeGeometry(smileCurve, 12, .007, 5, false), mouthMaterial, group)
    }
    const baked = bakePlush(group)
    plushTemplates.set(cacheKey, baked)
    return baked.clone(true)
  }
  for (const spec of toySpecs) {
    const plush = makePlush(spec.kind, spec.color)
    plush.scale.setScalar(spec.scale); plush.rotation.set(spec.rx, spec.ry, spec.rz)
    const bounds = new THREE.Box3().setFromObject(plush), size = bounds.getSize(new THREE.Vector3())
    plush.position.sub(bounds.getCenter(new THREE.Vector3()))
    const group = new THREE.Group(); group.add(plush)
    group.position.set(spec.x, Math.max(1.77 + size.y / 2, Math.min(spec.y, 4.04 - size.y / 2)), spec.z)
    cabinet.add(group); toyMeshes.set(spec.id, { group, rotation: group.rotation.clone() })
    toyStates.push({ id: spec.id, x: spec.x, y: group.position.y, z: spec.z, radius: Math.min(.49, Math.max(.32, Math.max(size.x, size.z) / 2)), halfHeight: size.y / 2, mode: 'bed', vy: 0, vx: 0, vz: 0, tilt: 0 })
  }
  const model = new ClawMachine(toyStates)
  const keys = new Set<string>()
  const pressed = new Set<string>()
  const prizeStorage = 'claw-prizes-v1'
  let savedPrizes: PrizeRecord[] = []
  try { const saved = JSON.parse(localStorage.getItem(prizeStorage) ?? '[]'); if (Array.isArray(saved)) savedPrizes = saved } catch { /* Collection works in memory when storage is unavailable. */ }
  const prizeBook = new PrizeBook(savedPrizes)
  prizeCount.textContent = String(prizeBook.entries.length)
  let previewRenderer: THREE.WebGLRenderer | undefined, previewScene: THREE.Scene | undefined, previewCamera: THREE.PerspectiveCamera | undefined, previewControls: OrbitControls | undefined
  let previewRoot: THREE.Group | undefined, previewHost: HTMLElement | null = null
  let revealTimer: ReturnType<typeof setTimeout> | undefined
  const thumbnails = new Map<number, string>()
  function ensurePreview() {
    if (previewRenderer) return
    previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    previewRenderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    previewRenderer.setClearColor(0x000000, 0)
    previewRenderer.toneMapping = THREE.NeutralToneMapping; previewRenderer.toneMappingExposure = 1
    previewScene = new THREE.Scene(); previewScene.environment = env.texture; previewScene.environmentIntensity = .75
    previewScene.add(new THREE.HemisphereLight('#fff9f4', '#836abb', 1.5))
    const light = new THREE.DirectionalLight('#fff7df', 2.6); light.position.set(-3, 5, 5); previewScene.add(light)
    const rim = new THREE.DirectionalLight('#a0f5ff', 1.3); rim.position.set(3, 2, -3); previewScene.add(rim)
    previewRoot = new THREE.Group(); previewScene.add(previewRoot)
    previewCamera = new THREE.PerspectiveCamera(34, 1, .1, 20); previewCamera.position.set(0, .15, 3.5)
    previewControls = new OrbitControls(previewCamera, previewRenderer.domElement)
    previewControls.enablePan = false; previewControls.enableDamping = true
    previewControls.autoRotate = true; previewControls.autoRotateSpeed = 1.5
    previewControls.minDistance = 2.3; previewControls.maxDistance = 5
    previewRenderer.domElement.setAttribute('aria-label', '드래그해서 회전하고 확대할 수 있는 획득한 인형')
  }
  function setPreview(record: PrizeRecord) {
    ensurePreview()
    previewRoot!.clear()
    const plush = makePlush(record.kind, record.color), bounds = new THREE.Box3().setFromObject(plush)
    const size = bounds.getSize(new THREE.Vector3()); plush.position.sub(bounds.getCenter(new THREE.Vector3()))
    const holder = new THREE.Group(); holder.add(plush); holder.scale.setScalar(1.7 / Math.max(size.x, size.y, size.z)); previewRoot!.add(holder)
    previewCamera!.position.set(0, .15, 3.5); previewControls!.target.set(0, 0, 0); previewControls!.update()
  }
  function sizePreview() {
    if (!previewHost || !previewRenderer) return
    const rect = previewHost.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return
    previewRenderer.setSize(rect.width, rect.height, false)
    previewCamera!.aspect = rect.width / rect.height; previewCamera!.updateProjectionMatrix()
  }
  function mountPreview(record: PrizeRecord, host: HTMLElement) {
    setPreview(record); previewHost = host; host.append(previewRenderer!.domElement); sizePreview()
    previewRenderer!.render(previewScene!, previewCamera!)
  }
  function thumbnail(record: PrizeRecord) {
    if (thumbnails.has(record.key)) return thumbnails.get(record.key)!
    setPreview(record); previewRenderer!.setSize(144, 144, false); previewCamera!.aspect = 1; previewCamera!.updateProjectionMatrix()
    previewRenderer!.render(previewScene!, previewCamera!)
    const url = previewRenderer!.domElement.toDataURL('image/png'); thumbnails.set(record.key, url); return url
  }
  function hideReveal() {
    clearTimeout(revealTimer); reveal.hidden = true
    if (previewHost === revealHost) { previewRenderer?.domElement.remove(); previewHost = null }
  }
  function showReveal(record: PrizeRecord) {
    hideReveal(); reveal.hidden = false; mountPreview(record, revealHost)
    status.textContent = `${record.name} 인형을 획득했습니다.`
    updateControls()
    revealTimer = setTimeout(() => { hideReveal(); updateControls() }, 2000)
  }
  function selectPrize(record: PrizeRecord) {
    detail.hidden = false; detailName.textContent = record.name
    prizeList.querySelectorAll<HTMLButtonElement>('button').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.prize) === record.key)))
    mountPreview(record, detailHost)
  }
  function renderPrizeList() {
    prizeList.replaceChildren()
    for (const record of [...prizeBook.entries].reverse()) {
      const item = document.createElement('li'), button = document.createElement('button'), image = document.createElement('img'), name = document.createElement('span')
      button.type = 'button'; button.dataset.prize = String(record.key); button.setAttribute('aria-pressed', 'false')
      image.src = thumbnail(record); image.alt = record.name; name.textContent = record.name
      button.append(image, name); button.addEventListener('click', () => selectPrize(record)); item.append(button); prizeList.append(item)
    }
    const latest = prizeBook.entries[prizeBook.entries.length - 1]
    if (latest) selectPrize(latest)
    else detail.hidden = true
  }
  prizesButton.addEventListener('click', () => {
    keys.clear(); pressed.clear(); updatePressed(); hideReveal(); prizesDialog.showModal(); controls.enabled = false
    renderPrizeList(); updateControls()
  })
  document.querySelector('#prizes-close')!.addEventListener('click', () => prizesDialog.close())
  prizesDialog.addEventListener('click', event => { if (event.target === prizesDialog) { const rect = prizesDialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) prizesDialog.close() } })
  prizesDialog.addEventListener('close', () => { previewRenderer?.domElement.remove(); previewHost = null; controls.enabled = true; keys.clear(); pressed.clear(); updatePressed(); updateControls() })
  new ResizeObserver(sizePreview).observe(detailHost)
  new ResizeObserver(sizePreview).observe(revealHost)
  function inputLocked() { return model.locked || prizesDialog.open || !reveal.hidden }
  function updatePressed() {
    directionButtons.forEach(button => button.classList.toggle('is-pressed', pressed.has(button.dataset.direction!)))
    dropButton.classList.toggle('is-pressed', pressed.has('space'))
  }
  const keyMap: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
  function start() { if (!inputLocked() && model.start()) { keys.clear(); updateControls() } }
  addEventListener('keydown', event => {
    const direction = keyMap[event.code]
    if (!direction && event.code !== 'Space') return
    if ((event.target as HTMLElement | null)?.closest('#claw-prizes, #prizes-dialog')) return
    if (prizesDialog.open) return
    event.preventDefault(); pressed.add(direction ?? 'space'); updatePressed()
    if (inputLocked()) return
    if (direction) keys.add(direction)
    else if (!event.repeat) start()
  })
  addEventListener('keyup', event => { const direction = keyMap[event.code]; if (direction) { keys.delete(direction); pressed.delete(direction) }; if (event.code === 'Space') pressed.delete('space'); updatePressed() })
  addEventListener('blur', () => { keys.clear(); pressed.clear(); updatePressed() })
  for (const button of directionButtons) {
    const direction = button.dataset.direction!
    button.addEventListener('pointerdown', event => { if (inputLocked() || event.button !== 0) return; event.preventDefault(); button.setPointerCapture(event.pointerId); keys.add(direction); pressed.add(direction); updatePressed() })
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => { keys.delete(direction); pressed.delete(direction); updatePressed() })
  }
  dropButton.addEventListener('pointerdown', () => { pressed.add('space'); updatePressed() })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) dropButton.addEventListener(name, () => { pressed.delete('space'); updatePressed() })
  dropButton.addEventListener('click', start)
  const phases: Record<ClawPhase, string> = { idle: '방향키로 집게를 이동하고 스페이스 바로 내리세요.', descending: '집게가 내려갑니다.', closing: '집게가 닫힙니다.', lifting: '집게가 올라갑니다.', carrying: '출구로 이동합니다.', opening: '집게가 열립니다.', releasing: '인형을 출구로 보냅니다.', returning: '집게가 돌아갑니다.' }
  let lastPhase: ClawPhase | undefined
  function updateControls() {
    directionButtons.forEach(button => { button.disabled = inputLocked() })
    dropButton.disabled = inputLocked()
    document.querySelector('.claw-controls')!.classList.toggle('locked', inputLocked())
    status.textContent = phases[model.phase]
  }
  function resize() {
    const w = viewport.clientWidth, h = viewport.clientHeight
    renderer.setSize(w, h); camera.aspect = w / Math.max(1, h)
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const distance = Math.max(7.8 / (2 * tangent), 6.2 / (2 * tangent * camera.aspect)) * 1.14
    camera.position.copy(controls.target).add(new THREE.Vector3(.30, .13, 1).normalize().multiplyScalar(distance))
    controls.minDistance = distance * .8; controls.maxDistance = distance * 1.3
    camera.updateProjectionMatrix(); controls.update()
  }
  new ResizeObserver(resize).observe(viewport); resize()
  let previous = performance.now()
  function frame(now: number) {
    const dt = Math.min(.04, Math.max(0, (now - previous) / 1000)); previous = now
    if (!document.hidden) {
      const dx = Number(keys.has('right')) - Number(keys.has('left')), dz = Number(keys.has('down')) - Number(keys.has('up'))
      if (!prizesDialog.open) { model.move(inputLocked() ? 0 : dx, inputLocked() ? 0 : dz, dt); model.update(dt) }
      if (lastPhase !== model.phase) { if (model.locked) keys.clear(); lastPhase = model.phase; updateControls() }
      claw.position.set(model.x, model.y, model.z)
      claw.rotation.z = model.locked ? Math.sin(now * .003) * .014 : 0
      fingers.forEach(finger => { finger.rotation.z = THREE.MathUtils.lerp(.25, -.16, model.closed) })
      gantry.position.z = model.z; trolley.position.x = model.x; trolley.position.z = model.z
      cable.position.x = model.x; cable.position.z = model.z
      const length = Math.max(.08, 5.36 - model.y - .25)
      wire.scale.y = length; wire.position.y = -length / 2
      if (Math.abs(coilLength - length) > .012) {
        const points: THREE.Vector3[] = []
        for (let i = 0; i <= 120; i++) { const t = i / 120, angle = t * Math.PI * 2 * 12; points.push(new THREE.Vector3(Math.cos(angle) * .062 - .07, -t * length, Math.sin(angle) * .062)) }
        const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 144, .009, 5, false)
        spring.geometry.dispose(); spring.geometry = geometry; coilLength = length
      }
      for (const toy of model.toys) {
        const data = toyMeshes.get(toy.id)!
        data.group.position.set(toy.x, toy.y, toy.z)
        data.group.rotation.set(data.rotation.x + toy.tilt, data.rotation.y, data.rotation.z + toy.tilt * .6)
        const compression = toy.mode === 'held' ? .97 : 1
        data.group.scale.set(1, compression, 1)
        if (toy.mode === 'won') {
          const record = prizeBook.claim(toySpecs[toy.id]!)
          if (record) {
            prizeCount.textContent = String(prizeBook.entries.length)
            try { localStorage.setItem(prizeStorage, JSON.stringify(prizeBook.entries)) } catch { /* The collection remains available for this session. */ }
            showReveal(record)
          }
        }
      }
      door.rotation.x = model.toys.some(toy => toy.mode === 'chute' && toy.y < 1) ? -.5 : 0
      buttonYellow.position.y = model.locked ? 1.57 : 1.6
      buttonPink.material = model.locked ? darkPink : pink
      if (!prizesDialog.open) {
        renderer.shadowMap.needsUpdate ||= model.locked || keys.size > 0 || model.toys.some(toy => toy.mode === 'falling' || toy.mode === 'chute')
        controls.update(); renderer.render(scene, camera)
      }
      if (previewHost && previewRenderer) { previewControls!.update(dt); previewRenderer.render(previewScene!, previewCamera!) }
    }
    requestAnimationFrame(frame)
  }
  document.addEventListener('visibilitychange', () => { previous = performance.now(); keys.clear(); pressed.clear(); updatePressed() })
  updateControls(); requestAnimationFrame(frame)
}
buildClawPage()
