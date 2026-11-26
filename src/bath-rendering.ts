import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Batch only rigid siblings; animated groups and transparent surfaces stay independent. */
export function batchBathMeshes(root: THREE.Object3D, exclude = new Set<THREE.Object3D>()) {
  const batches = new Map<string, THREE.Mesh[]>()
  for (const child of [...root.children]) {
    if (exclude.has(child)) continue
    if (child instanceof THREE.Group) batchBathMeshes(child, exclude)
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || Array.isArray(child.material) || child.material.transparent) continue
    const key = `${child.material.uuid}:${child.castShadow}:${child.receiveShadow}`
    const batch = batches.get(key) ?? []
    batch.push(child); batches.set(key, batch)
  }
  for (const batch of batches.values()) {
    if (batch.length < 2) continue
    const geometries = batch.map(object => {
      object.updateMatrix()
      const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
      return geometry.applyMatrix4(object.matrix)
    })
    const geometry = mergeGeometries(geometries)
    for (const source of geometries) source.dispose()
    if (!geometry) continue
    const first = batch[0]!
    const merged = new THREE.Mesh(geometry, first.material)
    merged.castShadow = first.castShadow; merged.receiveShadow = first.receiveShadow
    merged.userData.bathOwnedGeometry = true
    for (const object of batch) {
      root.remove(object)
      if (object.userData.bathOwnedGeometry) object.geometry.dispose()
    }
    geometry.computeBoundingSphere(); root.add(merged)
  }
}

export function disposeBathCharacter(root: THREE.Object3D) {
  root.traverse(object => {
    if (object instanceof THREE.InstancedMesh) object.dispose()
    if (object instanceof THREE.Mesh && object.userData.bathOwnedGeometry) object.geometry.dispose()
    if (object instanceof THREE.Sprite) { if (!object.userData.bathSharedTexture) object.material.map?.dispose(); object.material.dispose() }
  })
}
