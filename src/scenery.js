import * as T from 'three'
import { populate } from './landscape.js'

export function texture(w,h,draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'),w,h)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

// Branch clusters are crossed in 3D and instanced with varied tints in town and along the courses.
export function foliageMaterial(random) {
  const map=texture(512,512,ctx=>{
    for(let i=0;i<44;i++){
      const angle=i*2.4,r=199*Math.sqrt(random()),x=256+r*Math.cos(angle),y=256+r*Math.sin(angle)
      ctx.strokeStyle='#5e5142';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(256,300)
      ctx.quadraticCurveTo(256+.68*(x-256),286+.3*(y-300),x,y);ctx.stroke()
      for(let j=0;j<64;j++){
        const a=random()*Math.PI*2,d=Math.sqrt(random())*57
        const shade=Math.round(87+105*random()+(256-y)*.23)
        ctx.fillStyle='rgb('+shade+','+shade+','+Math.round(shade*.86)+')'
        ctx.beginPath();ctx.ellipse(x+d*Math.cos(a),y+d*Math.sin(a),4+random()*7,2+random()*3,a*.64,0,Math.PI*2);ctx.fill()
      }
    }
  })
  return new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.46})
}

export function pavement(normal,wet,random) {
  const asphalt = texture(1024,1024,(ctx,w,h) => {
    const image = ctx.createImageData(w,h)
    for (let x=0;x<w;x++) {
      const wear = 9 * Math.pow(Math.sin(x/w * Math.PI * 6),8) + random()*3
      for (let y=0;y<h;y++) {
        const value = 81 + (random()-.5)*41 - wear
        const i = 4*(y*w+x)
        image.data[i]=value; image.data[i+1]=value+2; image.data[i+2]=value+7; image.data[i+3]=255
      }
    }
    ctx.putImageData(image,0,0)
    for(let j=0;j<14;j++) {
      let x=random()*w,y=random()*h
      ctx.strokeStyle='#10101460';ctx.lineWidth=random()*1.8;ctx.beginPath();ctx.moveTo(x,y)
      for(let k=0;k<19;k++){x+=random()*17;y+=random()*23-11;ctx.lineTo(x,y)}
      ctx.stroke()
    }
    for(const x of [325,412,614,701]) {
      const grad=ctx.createLinearGradient(x-13,0,x+13,0)
      grad.addColorStop(0,'#0000');grad.addColorStop(.5,'#0c0b1326');grad.addColorStop(1,'#0000')
      ctx.fillStyle=grad;ctx.fillRect(x-13,0,26,h)
    }
    for(let i=0;i<600;i++) {
      ctx.fillStyle = random()>.5 ? '#0811200a' : '#ffffff06'
      ctx.fillRect(random()*w,random()*h,random()*4,random()*150)
    }
  })

  const surface=new T.MeshStandardMaterial({map:asphalt,normalMap:normal,normalScale:new T.Vector2(wet?.085:.23,wet?.085:.23),roughness:wet?.65:.84,metalness:wet?.42:.05,side:T.DoubleSide})
  if(wet) {
    const puddles=texture(512,512,(ctx,w,h)=>{
      ctx.fillStyle='#aaa';ctx.fillRect(0,0,w,h)
      for(let i=0;i<44;i++){
        const x=random()*w,y=random()*h,r=6+random()*33
        ctx.save();ctx.translate(x,y);ctx.scale(.75,1.47)
        const g=ctx.createRadialGradient(0,0,r*.63,0,0,r)
        g.addColorStop(0,'#181818');g.addColorStop(1,'#18181800');ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore()
      }
    })
    puddles.colorSpace=T.NoColorSpace
    surface.roughnessMap=puddles
  }
  return surface
}
export function createScenery(scene,circuit,weather,normal) {
  const {samples,track,length,id}=circuit
  const wet=weather===3,night=weather===2
  let seed = 213
  function random() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  if(id===0){
  const waves = texture(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#1192b6'
    ctx.fillRect(0,0,w,h)
    for(let i=0;i<24000;i++) {
      ctx.fillStyle = random()>.6 ? '#b7ffff40' : '#07569b36'
      ctx.fillRect(random()*w,random()*h,2+random()*8,.25+random()*1.5)
    }
  })
  waves.repeat.set(42,110)
  const water = new T.Mesh(new T.PlaneGeometry(2200,2200),new T.MeshBasicMaterial({map:waves,transparent:true,fog:false}))
  // Blend the water into the horizon of the sky panorama.
  water.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a *= smoothstep(.045, .12, gl_FragCoord.w * cameraPosition.y);\n#include <opaque_fragment>')
  }
  water.rotation.x = -Math.PI/2
  scene.add(water)
  }
  const roadMaterial=pavement(normal,wet,random)
  const curb = texture(32,128,(ctx,w,h) => {
    ctx.fillStyle='#f9f6eb'; ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#dc1422'; ctx.fillRect(0,0,w,h/2)
    ctx.fillStyle='#15202d55'
    for(let y=0;y<h;y+=8) ctx.fillRect(0,y,w,1)
  })
  const check = texture(32,32,ctx => {
    ctx.fillStyle='#fcfcf8'; ctx.fillRect(0,0,32,32)
    ctx.fillStyle='#151c25'; ctx.fillRect(0,0,16,16); ctx.fillRect(16,16,16,16)
  })
  check.repeat.set(15,1)
  function strip(left,right,y1,y2,color,map=null,repeat=1) {
    const points = [], uv = [], indices = []
    const n = samples.length
    for (let i=0;i<=n;i++) {
      const p = samples[i % n]
      for (const [lane,y] of [[left,y1],[right,y2]]) points.push(p.x-p.dz*lane, p.y+y, p.z+p.dx*lane)
      uv.push(0,repeat*i/n,1,repeat*i/n)
      const a = 2*i
      if (i<n) indices.push(a,a+1,a+2, a+1,a+3,a+2)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mat = map===roadMaterial ? roadMaterial : new T.MeshLambertMaterial({color,map,side:T.DoubleSide})
    const mesh=new T.Mesh(geo,mat) 
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  strip(-10.6,10.6,0,0,0xffffff,roadMaterial,Math.round(length/21.2))
  if(id!==1)strip(-38,-10.55,1.6,-.035,id===4?0xe6bc87:0x939449)
  strip(-10.6,-10.6,-100,0,0x978575)
  if(id===0 || id===1)strip(10.5,14,0,-54,0x94887a)
  else strip(10.55,34,-.035,id===2?-5:1,id===4?0xe6bc87:0x939449)
  for (const s of [-1,1]) {
    strip(s*7.16,s*7.36,.018,.018,0xfffff8)
    strip(s*7.49,s*8.38,.02,.075,0xffffff,curb,420)
    strip(s*8.38,s*10.48,.075,.008,0x849485)
    for (const y of [.27,.61]) {
      strip(s*10.37,s*10.37,y,y+.23,0xa3acb6)
      strip(s*10.37,s*10.48,y+.23,y+.26,0xf1f4fc)
      strip(s*10.37,s*10.46,y,y-.045,0x384353)
    }
  }

  // Batch repeated roadside objects by geometry, using per-instance transforms and colours.
  const cube = new T.BoxGeometry(), rock = new T.DodecahedronGeometry(1,1)
  const pine = new T.IcosahedronGeometry(1,1), roof = new T.ConeGeometry(1,1,4)
  const canopy=new T.PlaneGeometry(1,1)
  const glow=cube.clone(), grass=new T.BufferGeometry(), blades=[]
  for(let i=0;i<13;i++) {
    const x=random()-.5,z=random()-.5
    const h=.26+random()*.63,lean=random()*.28
    blades.push(x-.027,0,z,x+.027,0,z,x+.012+lean*.31,h*.67,z+.05,
      x-.027,0,z,x+.012+lean*.31,h*.67,z+.05,x-.012+lean*.31,h*.67,z+.05,
      x-.012+lean*.31,h*.67,z+.05,x+.012+lean*.31,h*.67,z+.05,x+lean,h,z+.12)
  }
  grass.setAttribute('position',new T.Float32BufferAttribute(blades,3));grass.computeVertexNormals()
  for(const shape of [rock,pine]) {
    const a=shape.attributes.position
    for(let i=0;i<a.count;i++) {
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i),factor=1+.124*Math.sin(21*x+18*y+9*z)
      a.setXYZ(i,x*factor,y*factor,z*factor)
    }
    shape.computeVertexNormals()
  }
  const batches = new Map(), obj = new T.Object3D()
  function item(geo,color,d,lane,height,w,h,l,turn=0) {
    const p = track(d,lane)
    obj.position.set(p.x,p.y + height,p.z)
    obj.rotation.set(0,Math.atan2(-p.dx,-p.dz)+turn,0)
    obj.scale.set(w,h,l)
    obj.updateMatrix()
    if(geo===pine && w<4){
      for(let k=0;k<3;k++)item(canopy,color,d,lane,height,w*2.7,h*2.65,1,turn+k*Math.PI/3)
    }
    const key=geo.id+':'+Math.floor(d/100)
    if(!batches.has(key))batches.set(key,{geo,items:[]})
    batches.get(key).items.push([obj.matrix.clone(),new T.Color(color).multiplyScalar(geo===glow && night?2:1)])
  }
  const box = (...args) => item(cube,...args)
  const light=(...args)=>item(glow,...args)
  populate({id,length,track,random,item,box,rock,pine,roof,light,grass,night})
  for (let d=-105;d<80;d+=15) for(const s of [-1,1]) {
    box(0x414653,d,s*10.85,4.1,.09,8.2,.09)
    box(d%30===0?0x101c2d:0xed1534,d,s*10.82,6.45,.81,3.45,.09)
    for(let j=0;j<3;j++) box(0xffffff,d,s*10.82,6.9-.26*j,.84,.105,.105)
  }
  for(let i=0;i<6;i++) {
    const l = i%2?-2.35:2.35, d = -7*i-.52
    box(0xf5f5f5,d,l,.017,3,.016,.15)
    for(const s of [-1,1]) box(0xf5f5f5,d-.68,l+1.45*s,.017,.1,.016,1.4)
  }
  function board(d,lane,y,w,h,map,turn=0) {
    const p=track(d,lane)
    const mesh = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
    mesh.position.set(p.x,p.y+y,p.z)
    mesh.rotation.y=Math.atan2(-p.dx,-p.dz)+turn
    scene.add(mesh)
    return mesh
  }
  if (id===1) {
    for(const [d,zh,en] of [[105,'国  贸','GUOMAO'],[472,'东三环','EAST 3RD RING RD'],[1220,'朝阳门','CHAOYANGMEN'],[1990,'建国门','JIANGUOMEN']]) {
      const guide=texture(1024,256,(ctx,w,h)=>{
        ctx.fillStyle='#08539f';ctx.fillRect(0,0,w,h)
        ctx.lineWidth=9;ctx.strokeStyle='white';ctx.strokeRect(9,9,w-18,h-18)
        ctx.fillStyle='white';ctx.textAlign='center';ctx.font='bold 108px Microsoft YaHei, sans-serif';ctx.fillText(zh,512,136)
        ctx.font='bold 50px Arial';ctx.fillText(en,512,206)
        for(const x of [120,905]){ctx.beginPath();ctx.moveTo(x-45,111);ctx.lineTo(x,58);ctx.lineTo(x+45,111);ctx.moveTo(x,58);ctx.lineTo(x,201);ctx.stroke()}
      })
      for(const s of [-1,1])box(0x808b95,d,10.4*s,3.8,.19,7.6,.19)
      box(0x808b95,d,0,7.51,21,.25,.25)
      board(d-.16,0,7.44,11,2.75,guide)
    }
  }
  const line = board(0,0,.035,15,1,check)
  line.rotation.order='YXZ'
  line.rotation.x=-Math.PI/2
  const sign = texture(2048,256,(ctx,w,h)=>{
    ctx.fillStyle='#101b2a'; ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#ff1932'; ctx.fillRect(0,238,w,18)
    ctx.transform(1,0,-.38,1,0,0)
    for(let i=0;i<3;i++) ctx.fillRect(408+i*58,52,39,130)
    ctx.fillStyle='#fff'; ctx.font='1000 146px Arial'; ctx.fillText('SOLO RACING',618,169)
  })
  for(const s of [-1,1]) box(0x1f2732,0,s*10.08,3.4,.57,6.8,.8)
  box(0x17202e,0,0,6.7,21,2.55,.65)
  board(-.34,0,6.7,21,2.55,sign)
  for(const s of [-1,1]) {
    const arrow=texture(128,128,ctx=>{
      ctx.fillStyle='#101725';ctx.fillRect(0,0,128,128)
      ctx.fillStyle='#ffe024';ctx.beginPath()
      for(const [x,y] of [[-55,0],[0,0],[56,64],[0,128],[-55,128],[0,64]]) ctx.lineTo(64+x*s,y)
      ctx.fill()
    })
    for(let d=0;d<length;d+=19) if(track(d).bend*s>.009) {
      box(0x323e46,d,-10.59*s,1.1,.14,2.2,.14)
      board(d,-10.43*s,2.2,1.65,1.65,arrow,s*.63)
    }
  }
  const matte=new T.MeshLambertMaterial({flatShading:true,side:T.DoubleSide}),lit=new T.MeshBasicMaterial()
  const foliage=foliageMaterial(random)
  for(const {geo,items} of batches.values()) {
    const mesh=new T.InstancedMesh(geo,geo===glow?lit:geo===canopy?foliage:matte,items.length)
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=geo!==glow && geo!==grass; mesh.receiveShadow=true
    scene.add(mesh)
  }
}
