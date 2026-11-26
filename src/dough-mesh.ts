import * as THREE from 'three'

const radius = 1.85
function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y)
  let fx = x - ix, fy = y - iy
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(ix, iy), hash(ix + 1, iy), fx), THREE.MathUtils.lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy)
}

export function makeDoughGeometry(segments = 112, rings = 34) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = []
  const sideCount = 1 + rings * segments
  const bubbles = Array.from({ length: 110 }, (_, i) => ({ x: hash(i, 5) * 1.8 - .9, y: hash(i, 9) * 1.8 - .9, size: .024 + hash(i, 17) * .065, depth: .004 + hash(i, 23) * .012 }))
  for (let side = 0; side < 2; side++) {
    positions.push(0, 0, side === 0 ? .022 : -.017); uvs.push(.5, .5)
    for (let ring = 1; ring <= rings; ring++) for (let i = 0; i < segments; i++) {
      const r = ring / rings, a = i / segments * Math.PI * 2
      const edge = 1 + .018 * Math.sin(a * 3 + .7) + .012 * Math.sin(a * 5 - .6) + .006 * Math.cos(a * 9)
      const x = Math.cos(a) * r * edge, y = Math.sin(a) * r * edge
      const rim = Math.exp(-(((r - .9) / .095) ** 2))
      let pore = 0
      for (const bubble of bubbles) pore += Math.exp(-((x - bubble.x) ** 2 + (y - bubble.y) ** 2) / bubble.size ** 2) * bubble.depth
      const uneven = (noise(x * 12 + 20, y * 12 + 20) - .5) * .011
      const wave = Math.sin(a * 3 + .6) * r ** 4 * .028 + Math.sin(a * 5) * r ** 6 * .012
      const crease = .012 * Math.exp(-(((r - .78) / .037) ** 2))
      const z = side === 0 ? .022 + .091 * rim + .008 * r * r + uneven - Math.min(.019, pore) - crease : -.017 - .055 * rim - .006 * r * r + uneven * .5
      positions.push(x * radius, y * radius, z + wave); uvs.push(x * .48 + .5, y * .48 + .5)
    }
    const offset = side * sideCount
    const triangle = (a: number, b: number, c: number) => side === 0 ? indices.push(a + offset, b + offset, c + offset) : indices.push(c + offset, b + offset, a + offset)
    for (let i = 0; i < segments; i++) triangle(0, 1 + i, 1 + (i + 1) % segments)
    for (let ring = 1; ring < rings; ring++) for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments, inner = 1 + (ring - 1) * segments, outer = inner + segments
      triangle(inner + i, outer + i, outer + next); triangle(inner + i, outer + next, inner + next)
    }
  }
  const edge = 1 + (rings - 1) * segments
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments
    indices.push(edge + i, edge + i + sideCount, edge + next + sideCount, edge + i, edge + next + sideCount, edge + next)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere()
  return geometry
}

function doughTextures() {
  const size = 768
  const albedo = document.createElement('canvas'), bump = document.createElement('canvas')
  albedo.width = albedo.height = bump.width = bump.height = size
  const colorContext = albedo.getContext('2d')!, bumpContext = bump.getContext('2d')!
  const colors = colorContext.createImageData(size, size), heights = bumpContext.createImageData(size, size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4
    const broad = noise(x / 72, y / 72), middle = noise(x / 9, y / 9), fine = hash(x + .5, y + .5)
    const flour = Math.max(0, noise(x / 24 + 30, y / 24 + 30) - .35)
    const grain = (fine - .5) * 13 + (middle - .5) * 8
    const brightness = (broad - .5) * 13 + flour * 27 + grain
    colors.data[i] = 222 + brightness; colors.data[i + 1] = 206 + brightness; colors.data[i + 2] = 177 + brightness
    colors.data[i + 3] = 255
    const height = 120 + (middle - .5) * 63 + (fine - .5) * 64 + (broad - .5) * 27
    heights.data[i] = heights.data[i + 1] = heights.data[i + 2] = height; heights.data[i + 3] = 255
  }
  // Pores have a soft compressed center and an irregular raised flour edge.
  // Bake the height/colour detail once; all subsequent deformation is on GPU.
  for (let pore = 0; pore < 2400; pore++) {
    const cx = hash(pore, 37) * size, cy = hash(pore, 53) * size
    const r = 1.6 + hash(pore, 79) * 5.5, squash = .65 + hash(pore, 83) * .6
    const depth = 22 + hash(pore, 97) * 60
    for (let y = Math.max(0, Math.floor(cy - r * squash)); y <= Math.min(size - 1, cy + r * squash); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(size - 1, cx + r); x++) {
        const d = ((x - cx) / r) ** 2 + ((y - cy) / (r * squash)) ** 2
        if (d > 1) continue
        const dip = (1 - d) ** 2 * depth
        const ridge = Math.exp(-(((Math.sqrt(d) - .78) / .13) ** 2)) * depth * .22
        const i = (y * size + x) * 4
        const value = heights.data[i] - dip + ridge
        heights.data[i] = heights.data[i + 1] = heights.data[i + 2] = value
        const shade = ridge * .15 - dip * .16
        colors.data[i] += shade; colors.data[i + 1] += shade; colors.data[i + 2] += shade
      }
    }
  }
  colorContext.putImageData(colors, 0, 0); bumpContext.putImageData(heights, 0, 0)
  const map = new THREE.CanvasTexture(albedo), bumpMap = new THREE.CanvasTexture(bump)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = bumpMap.anisotropy = 4
  return { map, bumpMap }
}

export function createDough() {
  const geometry = makeDoughGeometry()
  const textures = doughTextures()
  const material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: textures.map, bumpMap: textures.bumpMap,
    bumpScale: .067, roughness: .94, metalness: 0, sheen: .16, sheenRoughness: .95, sheenColor: new THREE.Color('#f8e8cf') })
  const uniforms = { doughStretch: { value: 1 }, doughSpin: { value: 0 }, doughPhase: { value: 0 }, doughTime: { value: 0 }, doughGrip: { value: 0 }, doughElastic: { value: 0 } }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      uniform float doughStretch, doughSpin, doughPhase, doughTime, doughGrip, doughElastic;
      vec3 doughWarp(vec3 p) {
        float r=clamp(length(p.xy)/1.85,0.,1.05);
        float c=cos(doughPhase), s=sin(doughPhase);
        p.xy=mat2(c,s,-s,c)*p.xy;
        float a=atan(p.y,p.x);
        float expansion=1.+.17*min(1.,doughSpin*doughSpin/100.);
        float sx=doughStretch*expansion, sy=pow(doughStretch,-.26)*expansion;
        float centerThin=clamp(1./(sx*sy),.34,1.35);
        p.z*=mix(centerThin,.94,smoothstep(.71,.97,r));
        float ripple=(.009+min(.115,abs(doughSpin)*.008)+min(.035,abs(doughElastic)*.025))*pow(r,4.);
        float held=1.-doughGrip*.85*pow(abs(cos(a)),6.);
        p.z+=ripple*held*(sin(a*3.+doughTime*2.)*.72+sin(a*5.-doughTime*2.7)*.28);
        p.xy*=vec2(sx,sy);
        p.y-=max(0.,doughStretch-1.)*.085*(1.-pow(abs(cos(a)),4.))*r*r;
        return p;
      }
      vec3 doughNormal(vec3 p,vec3 n) {
        vec3 t=normalize(cross(abs(n.z)<.9?vec3(0.,0.,1.):vec3(0.,1.,0.),n));
        vec3 b=cross(n,t);
        vec3 dt=doughWarp(p+t*.002)-doughWarp(p-t*.002);
        vec3 db=doughWarp(p+b*.002)-doughWarp(p-b*.002);
        return normalize(cross(dt,db));
      }`)
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=doughNormal(position,objectNormal);')
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=doughWarp(transformed);')
  }
  material.customProgramCacheKey = () => 'mamma-dough-1'
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  return { mesh, uniforms, dispose() { geometry.dispose(); material.dispose(); textures.map.dispose(); textures.bumpMap.dispose() } }
}
