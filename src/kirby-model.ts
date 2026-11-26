import * as THREE from 'three'

// Face paint is projected onto the sphere, so features follow its curvature and lighting.
function faceTexture(expression: 'idle' | 'inhale' | 'full') {
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#ffa1ca';ctx.fillRect(0,0,1024,1024)
  function oval(x:number,y:number,rx:number,ry:number,color:string,angle=0) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
  }
  function cheek(x:number,y:number) {
    const g=ctx.createRadialGradient(x,y,3,x,y,95);g.addColorStop(0,'#ee528f');g.addColorStop(.45,'#f572a6');g.addColorStop(1,'#ffa1ca');ctx.fillStyle=g;ctx.fillRect(x-96,y-96,192,192)
  }
  const full=expression==='full', eyeY=full?390:285
  cheek(265,full?535:450);cheek(759,full?535:450)
  for(const [x,angle] of [[390,full?.38:-.1],[634,full?.38:-.1]]) {
    oval(x,eyeY,47,full?91:124,'#200e26',angle)
    if(!full)oval(x+4,eyeY+63,30,43,'#18488f',angle)
    oval(x-10,eyeY-47,24,37,'#ffffff',angle)
  }
  if(expression==='inhale') {
    oval(512,666,207,266,'#d75183')
    const mouth=ctx.createRadialGradient(510,495,5,512,660,260);mouth.addColorStop(0,'#210516');mouth.addColorStop(.6,'#720b2c');mouth.addColorStop(1,'#b72a4b')
    ctx.save();ctx.beginPath();ctx.ellipse(512,666,192,250,0,0,Math.PI*2);ctx.clip();ctx.fillStyle=mouth;ctx.fillRect(280,400,470,550)
    const tongue=ctx.createLinearGradient(0,720,0,935);tongue.addColorStop(0,'#ff92ae');tongue.addColorStop(1,'#d7487b');ctx.fillStyle=tongue;ctx.beginPath();ctx.ellipse(512,862,181,112,-.12,0,Math.PI*2);ctx.fill();ctx.restore()
    oval(669,500,8,11,'#ffbbcf')
  } else if(full) {
    ctx.strokeStyle='#75213c';ctx.lineWidth=17;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(468,545);ctx.quadraticCurveTo(514,591,552,536);ctx.stroke()
    oval(369,621,17,22,'#fff4fa');oval(613,618,10,14,'#ffe4ef')
  } else { oval(512,590,30,43,'#9e2145');oval(512,610,20,17,'#f7678e') }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace
  return texture
}

export function createKirby() {
  const group=new THREE.Group(), sphere=new THREE.SphereGeometry(1,64,48)
  const idle=faceTexture('idle'), inhale=faceTexture('inhale'), full=faceTexture('full')
  const uniforms={inhalePaint:{value:inhale},idlePaint:{value:idle},fullPaint:{value:full},openAmount:{value:0},fullAmount:{value:0}}
  const skin=new THREE.MeshStandardMaterial({color:0xffa1ca,roughness:.48,metalness:0})
  const bodyMaterial=skin.clone()
  bodyMaterial.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='varying vec3 vSkinPosition;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSkinPosition=position;')
    shader.fragmentShader='varying vec3 vSkinPosition; uniform sampler2D inhalePaint; uniform sampler2D idlePaint; uniform sampler2D fullPaint; uniform float openAmount; uniform float fullAmount;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 normalUV=vec2(vSkinPosition.x/1.85+.5,vSkinPosition.y/1.85+.5);
      vec2 fullUV=vec2(vSkinPosition.x/1.05+.5,(vSkinPosition.y-.48)/.85+.5);
      vec2 uv=mix(normalUV,fullUV,fullAmount);
      vec3 paint=mix(texture2D(idlePaint,uv).rgb,texture2D(inhalePaint,uv).rgb,openAmount);
      paint=mix(paint,texture2D(fullPaint,uv).rgb,fullAmount);
      float border=smoothstep(0.0,.10,uv.x)*smoothstep(0.0,.10,uv.y)*smoothstep(0.0,.10,1.0-uv.x)*smoothstep(0.0,.10,1.0-uv.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,paint,border*smoothstep(.05,.35,vSkinPosition.z));`)
  }
  const red=new THREE.MeshStandardMaterial({color:0xe42548,roughness:.4})
  const ball=(material:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{
    const mesh=new THREE.Mesh(sphere,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);group.add(mesh);return mesh
  }
  const body=ball(bodyMaterial,0,0,0,1,1,1)
  const feet=[ball(red,-.57,-.84,.15,.48,.27,.43),ball(red,.57,-.84,.15,.48,.27,.43)]
  const arms=[ball(skin,-.96,.15,0,.35,.29,.33),ball(skin,.96,.15,0,.35,.29,.33)]
  return {
    group,
    update(time:number,open:number,filled:number) {
      uniforms.openAmount.value=open;uniforms.fullAmount.value=filled
      const size=1+filled*.48
      body.scale.set(size*(1+open*.025),size*(1-open*.035),size)
      const phase=time*.009
      feet.forEach((foot,i)=>{
        const side=i?1:-1
        foot.position.set(side*(.57+filled*.34),-.84-filled*.16,.15+filled*.60)
        foot.scale.set(.48-filled*.15,.27+filled*.08,.43-filled*.11)
        foot.rotation.z=side*Math.sin(phase)*.28*(1-filled)+side*filled*.35
      })
      arms.forEach((arm,i)=>{
        const side=i?1:-1
        arm.position.set(side*(.96-filled*.18),.15+filled*.31,filled*1.05)
        arm.scale.set(.35-filled*.13,.29-filled*.06,.33-filled*.08)
        arm.rotation.z=side*(.2+open*.5)
      })
    },
    dispose(){sphere.dispose();skin.dispose();bodyMaterial.dispose();red.dispose();idle.dispose();inhale.dispose();full.dispose()}
  }
}
