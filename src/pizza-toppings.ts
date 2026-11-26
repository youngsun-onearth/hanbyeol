import * as THREE from 'three'

const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)
export function createPizzaToppings() {
  const group = new THREE.Group()
  group.visible = false
  let seed = 731
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const textures: THREE.Texture[] = [], geometries: THREE.BufferGeometry[] = [], materials: THREE.Material[] = []
  function texture(kind: 'cheese' | 'salami') {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = kind === 'cheese' ? '#f4d17b' : '#ac3022'; ctx.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 850; i++) {
      const x = random() * 512, y = random() * 512, r = kind === 'cheese' ? 2 + random() * 15 : 1 + random() * 5
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
      gradient.addColorStop(0, kind === 'cheese' ? (i % 4 ? '#fff1b995' : '#8c3f1cad') : (i % 3 ? '#ffe0abcc' : '#511b1acc'))
      gradient.addColorStop(1, kind === 'cheese' ? '#e6b34f00' : '#b9402800')
      ctx.fillStyle = gradient; ctx.fillRect(x-r, y-r, r*2, r*2)
    }
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace
    textures.push(map); return map
  }
  function material(parameters: THREE.MeshStandardMaterialParameters) {
    const result = new THREE.MeshStandardMaterial(parameters); materials.push(result); return result
  }
  function disk(radius: number, uneven: number) {
    const geo = new THREE.CircleGeometry(radius, 96), positions = geo.getAttribute('position')
    for (let i = 1; i < positions.count; i++) {
      const angle = Math.atan2(positions.getY(i), positions.getX(i))
      const variation = 1 + uneven * (Math.sin(angle * 9) + Math.cos(angle * 13) * .4)
      positions.setXYZ(i, positions.getX(i) * variation, positions.getY(i) * variation, .005 * Math.sin(angle * 7))
    }
    geo.computeVertexNormals(); geometries.push(geo); return geo
  }
  const sauce = new THREE.Mesh(disk(1.65, .012), material({ color: '#a92412', roughness: .47 }))
  const cheese = new THREE.Mesh(disk(1.58, .019), material({ color: '#fff6cd', map: texture('cheese'), roughness: .44, metalness: 0 }))
  sauce.position.z = .041; cheese.position.z = .052; group.add(sauce, cheese)
  type Drop = { x: number; y: number; z: number; angle: number; scale: number; delay: number; height: number }
  const batches: { mesh: THREE.InstancedMesh; drops: Drop[]; scale: THREE.Vector3 }[] = []
  function batch(geometry: THREE.BufferGeometry, mat: THREE.Material, count: number, scale: THREE.Vector3, kind: string) {
    geometries.push(geometry)
    const mesh = new THREE.InstancedMesh(geometry, mat, count)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false
    const drops: Drop[] = []
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + (kind === 'salami' ? 0 : .8), radius = Math.sqrt((i + .6) / count) * 1.36
      drops.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
        z: kind === 'salami' ? .085 : .13, angle: random() * Math.PI * 2,
        scale: .83 + random() * .3, delay: .38 + random() * .85, height: 3.1 + random() * 1.5 })
    }
    batches.push({ mesh, drops, scale }); group.add(mesh)
  }
  const salami = new THREE.CylinderGeometry(1, 1.02, 1, 28); salami.rotateX(Math.PI / 2)
  batch(salami, material({ map: texture('salami'), color: '#efbc93', roughness: .57 }), 17, new THREE.Vector3(.19, .19, .035), 'salami')
  batch(new THREE.TorusGeometry(1, .28, 8, 20), material({ color: '#28251c', roughness: .42 }), 12, new THREE.Vector3(.082, .082, .055), 'olive')
  const leaf = new THREE.Shape()
  leaf.moveTo(0, -.7); leaf.bezierCurveTo(-.8, -.2, -.62, .65, 0, 1); leaf.bezierCurveTo(.62, .65, .8, -.2, 0, -.7)
  const leafGeo = new THREE.ShapeGeometry(leaf, 14), leafPositions = leafGeo.getAttribute('position')
  for (let i = 0; i < leafPositions.count; i++) leafPositions.setZ(i, .16 * (1 - Math.abs(leafPositions.getX(i)) / .8))
  leafGeo.computeVertexNormals()
  batch(leafGeo, material({ color: '#38722a', roughness: .62, side: THREE.DoubleSide }), 9, new THREE.Vector3(.19, .26, .17), 'basil')
  // Mushroom caps and stems share a drop so they land together.
  const mushroom = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI, 0, Math.PI)
  mushroom.rotateX(Math.PI / 2)
  batch(mushroom, material({ color: '#d6bc94', roughness: .83, side: THREE.DoubleSide }), 7, new THREE.Vector3(.18, .12, .07), 'mushroom')
  const caps = batches[batches.length - 1]
  batch(new THREE.BoxGeometry(1, 1, 1), material({ color: '#efe2be', roughness: .86 }), 7, new THREE.Vector3(.065, .14, .04), 'stem')
  batches[batches.length - 1].drops = caps.drops
  const dummy = new THREE.Object3D()
  let settled = false
  return {
    group,
    update(elapsed: number, enabled: boolean) {
      group.visible = enabled
      if (!enabled) { settled = false; return }
      if (settled) return
      const spread = smooth(.25, .75, elapsed)
      sauce.scale.setScalar(Math.max(.001, spread)); cheese.scale.setScalar(Math.max(.001, smooth(.35, .9, elapsed)))
      for (const { mesh, drops, scale } of batches) {
        drops.forEach((drop, i) => {
          const t = Math.max(0, elapsed - drop.delay), landing = Math.sqrt(2 * drop.height / 8.5)
          const falling = Math.max(0, drop.height - 4.25 * t * t)
          const bounceTime = t - landing
          const bounce = bounceTime > 0 ? Math.abs(Math.sin(bounceTime * 17)) * .08 * Math.exp(-bounceTime * 12) : 0
          const isStem = mesh === batches[batches.length - 1].mesh
          dummy.position.set(drop.x, drop.y - (isStem ? .07 : 0), drop.z + falling + bounce)
          dummy.rotation.set(t < landing ? Math.sin(t * 4 + i) * .25 : 0, 0, drop.angle)
          dummy.scale.copy(scale).multiplyScalar(elapsed < drop.delay ? .001 : drop.scale)
          dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix)
        })
        mesh.instanceMatrix.needsUpdate = true
      }
      settled = elapsed >= 3.1
    },
    dispose() { geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); batches.forEach(b => b.mesh.dispose()) },
  }
}
