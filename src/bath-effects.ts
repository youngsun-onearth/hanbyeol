import * as THREE from 'three'

const foamMaterial = new THREE.MeshStandardMaterial({ color: '#f5ffff', roughness: .28, metalness: .02 })
const transform = new THREE.Object3D()
const bucketMaterial = new THREE.MeshStandardMaterial({ color: '#a8d8ee', roughness: .35, side: THREE.DoubleSide })
const bucketGeometry = new THREE.CylinderGeometry(.28, .22, .34, 20, 1, true)
const bucketBase = new THREE.CylinderGeometry(.22, .22, .04, 20)
const bucketHandle = new THREE.TorusGeometry(.27, .022, 6, 20, Math.PI)
const bucketWaterGeometry = new THREE.CircleGeometry(.25, 20)
const waterMaterial = new THREE.MeshBasicMaterial({ color: '#69cfff', transparent: true, opacity: .48, depthWrite: false, side: THREE.DoubleSide })
const waterGeometry = new THREE.CylinderGeometry(.08, .36, 1.9, 12, 1, true)
const dirtMaterial = new THREE.MeshStandardMaterial({ color: '#71604b', roughness: 1 })
const wakeGeometry = new THREE.RingGeometry(.4, .43, 32)
const wakeMaterial = new THREE.MeshBasicMaterial({ color: '#edffff', transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide })
export interface BathEffects { root: THREE.Group; clouds: THREE.Sprite[]; foam: THREE.InstancedMesh; fullness: number; bucket: THREE.Group; pour: THREE.Mesh; dirt: THREE.InstancedMesh; wake: THREE.InstancedMesh }

export function createBathEffects(texture: THREE.Texture, sphere: THREE.BufferGeometry, compact: boolean): BathEffects {
  const root = new THREE.Group(), clouds: THREE.Sprite[] = []
  for (let i = 0; i < (compact ? 4 : 6); i++) {
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0 }))
    cloud.userData.bathSharedTexture = true; cloud.visible = false
    root.add(cloud); clouds.push(cloud)
  }
  const foam = new THREE.InstancedMesh(sphere, foamMaterial, compact ? 72 : 112)
  foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  foam.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6)
  foam.visible = false; root.add(foam)
  const bucket = new THREE.Group()
  bucket.add(new THREE.Mesh(bucketGeometry, bucketMaterial))
  const base = new THREE.Mesh(bucketBase, bucketMaterial); base.position.y = -.16; bucket.add(base)
  const handle = new THREE.Mesh(bucketHandle, bucketMaterial); handle.position.y = .12; bucket.add(handle)
  const surface = new THREE.Mesh(bucketWaterGeometry, waterMaterial); surface.rotation.x = -Math.PI / 2; surface.position.y = .11; bucket.add(surface)
  bucket.visible = false; root.add(bucket)
  const pour = new THREE.Mesh(waterGeometry, waterMaterial); pour.visible = false; root.add(pour)
  const dirt = new THREE.InstancedMesh(sphere, dirtMaterial, compact ? 24 : 40)
  dirt.instanceMatrix.setUsage(THREE.DynamicDrawUsage); dirt.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .1, 0), 2)
  dirt.visible = false; root.add(dirt)
  const wake = new THREE.InstancedMesh(wakeGeometry, wakeMaterial, 3)
  wake.instanceMatrix.setUsage(THREE.DynamicDrawUsage); wake.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .2, 0), 2)
  wake.visible = false; root.add(wake)
  return { root, clouds, foam, fullness: 0, bucket, pour, dirt, wake }
}

export function updateBathEffects(effects: BathEffects, hotBath: boolean, foamAmount: number, elapsed: number, dt: number, phase: number) {
  for (let i = 0; i < effects.clouds.length; i++) {
    const cloud = effects.clouds[i]!
    cloud.visible = hotBath
    if (!hotBath) continue
    const rise = (elapsed * .28 + i / effects.clouds.length + phase) % 1
    cloud.position.set(Math.sin(i * 2.4 + elapsed * .7) * .3, 1.7 + rise * 1.5, Math.cos(i * 2.4) * .2)
    cloud.scale.setScalar(.6 + rise * .9)
    cloud.material.opacity = Math.sin(rise * Math.PI) * .9
  }
  effects.fullness = THREE.MathUtils.lerp(effects.fullness, foamAmount, 1 - Math.exp(-dt * 6))
  effects.foam.visible = effects.fullness > .01
  if (!effects.foam.visible) return
  const count = Math.ceil(8 + effects.fullness * (effects.foam.instanceMatrix.count - 8))
  effects.foam.count = count
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399, radius = .27 + effects.fullness * .22
    transform.rotation.set(0, 0, 0)
    transform.position.set(Math.sin(angle) * radius, .16 + i % 14 / 13 * (.6 + effects.fullness * 1.1) + Math.sin(elapsed * 2 + i) * .025, Math.cos(angle) * radius)
    transform.scale.setScalar((.07 + (i % 5) * .018) * (.8 + effects.fullness * 1.15))
    transform.updateMatrix(); effects.foam.setMatrixAt(i, transform.matrix)
  }
  effects.foam.instanceMatrix.needsUpdate = true
}

export function updateBathExtras(effects: BathEffects, cooling: number, scrubbing: boolean, swimming: boolean, elapsed: number) {
  effects.bucket.visible = cooling > 0
  effects.pour.visible = cooling > .45 && cooling < 2.3
  if (effects.bucket.visible) {
    const progress = 2.6 - cooling
    effects.bucket.position.set(-.15, 2.65 + Math.sin(progress * 2) * .1, .05)
    effects.bucket.rotation.z = -Math.min(1.6, Math.max(0, Math.sin(progress / 2.6 * Math.PI) * 1.9))
    effects.pour.position.set(.02, 1.55, .05); effects.pour.scale.set(1 + Math.sin(elapsed * 25) * .15, 1, 1)
  }
  effects.dirt.visible = scrubbing
  if (scrubbing) {
    for (let i = 0; i < effects.dirt.count; i++) {
      const t = (elapsed * 1.7 + i / effects.dirt.count) % 1, angle = i * 2.399
      transform.position.set(Math.sin(angle) * t * 1.2, .12 + t * 1.5 - 2.7 * t * t, -.25 + Math.cos(angle) * t * 1.2)
      transform.rotation.set(i + t * 8, i * 1.3, t * 5)
      transform.scale.set(.018 + i % 3 * .007, .018, .05 + i % 4 * .009)
      transform.updateMatrix(); effects.dirt.setMatrixAt(i, transform.matrix)
    }
    effects.dirt.instanceMatrix.needsUpdate = true
  }
  effects.wake.visible = swimming
  if (swimming) {
    for (let i = 0; i < 3; i++) {
      const t = (elapsed * 1.5 + i / 3) % 1
      transform.position.set(0, .15, .25 + t * 1.1); transform.rotation.set(-Math.PI / 2, 0, 0); transform.scale.setScalar(.4 + t)
      transform.updateMatrix(); effects.wake.setMatrixAt(i, transform.matrix)
    }
    effects.wake.instanceMatrix.needsUpdate = true
  }
}
