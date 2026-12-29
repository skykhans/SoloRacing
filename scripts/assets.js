// Original parametric coachwork, in metres. Regenerate the compressed meshes with npm run assets.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Document, NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import { encodeToKTX2 } from 'ktx2-encoder'
import { writeFile } from 'node:fs/promises'

const io=new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({'draco3d.encoder':await draco.createEncoderModule()})
const pieces=new Map()
function add(name,g,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
  if(!pieces.has(name))pieces.set(name,[])
  g.deleteAttribute('uv')
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
  pieces.get(name).push(g.index?g.toNonIndexed():g)
}
function box(name,w,h,l,x,y,z,r=.012,...rot) {
  add(name,new RoundedBoxGeometry(w,h,l,2,r),x,y,z,...rot)
}
function pipe(name,points,radius=.008) {
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  add(name,new T.TubeGeometry(path,points.length*4,radius,8))
}
function skin(name,rows) {
  const indices=[],n=rows[0].length
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++) {
    const a=i*n+j
    indices.push(a,a+n,a+1,a+n,a+n+1,a+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  add(name,geo)
}
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
async function save(file) {
  const doc=new Document(),buffer=doc.createBuffer(),scene=doc.createScene()
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({quantizePosition:15,quantizeNormal:12})
  const accessor=(data,type)=>doc.createAccessor().setType(type).setArray(data).setBuffer(buffer)
  let triangles=0
  for(const [name,parts] of pieces) {
    const geo=mergeVertices(mergeGeometries(parts),.00001)
    triangles+=geo.index.count/3
    const primitive=doc.createPrimitive().setAttribute('POSITION',accessor(geo.attributes.position.array,'VEC3'))
      .setAttribute('NORMAL',accessor(geo.attributes.normal.array,'VEC3')).setIndices(accessor(geo.index.array,'SCALAR'))
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)))
  }
  await io.write(`src/assets/${file}.glb`,doc)
  console.log(file,triangles,'triangles')
  pieces.clear()
}
for(let id=0;id<4;id++) {
  const top=[1.35,1.49,1.4,1.19][id],start=[-1.17,-1.35,-1.04,-1.58][id]
  const end=[1.59,1.98,1.56,1.26][id],roof=[.56,1.34,.78,.32][id]
  const nose=[.55,.65,.63,.445][id],trunk=[.89,1,.86,.8][id]
  const shoulder=z=>.766+.08*Math.exp(-(((Math.abs(z)-1.38)/.48)**2))+(nose-.766)*(1-smooth(-2.32,-1.38,z))+(trunk-.77)*smooth(.5,2.25,z)
  const width=z=>.978+.087*Math.exp(-(((Math.abs(z)-1.38)/.46)**2))-.135*(1-smooth(-2.33,-1.68,z))-.04*smooth(1.85,2.24,z)
  const arch=z=>Math.sqrt(Math.max(0,.424**2-(Math.abs(z)-1.38)**2))
  const profile=(u,z)=>{
    const v=Math.abs(u),w=width(z),y=shoulder(z)
    const floor=.146+smooth(.875,.956,Math.abs(z))*(1-smooth(1.804,1.902,Math.abs(z)))*.215+arch(z)
    const shoulderDrop=smooth(.66,.85,v)*.047
    const t=smooth(.84,1,v)
    const x=w*(v<.84?v*1.14:.958+.042*Math.sin((v-.84)*14))
    return [Math.sign(u)*x,T.MathUtils.lerp(y-.024*v*v-shoulderDrop+.035*Math.exp(-(((v-.71)/.1)**2)),floor,t),z]
  }
  const rows=sample(192,t=>sample(48,u=>profile(2*u-1,-2.32+4.54*t)))
  skin('Paint',rows)
  for(const row of [rows[0],rows.at(-1)])skin('Paint',[row,row.map(([x,,z])=>[x,.156,z])])
  const glass=(u,z)=>{
    const a=clamped((z-start)/(-.26-start)),b=clamped((end-z)/(end-roof))
    const rise=Math.min(1-(1-a)**1.38,1-(1-b)**1.3)
    const height=(top-shoulder(z))*rise
    return [(.858-.178*rise)*u,shoulder(z)+height*(1-.082*u*u-.25*u**10)-.012,z]
  }
  function clamped(x){return T.MathUtils.clamp(x,0,1)}
  const cabin=sample(80,t=>{
    const z=start+(end-start)*t
    return [[-.856,shoulder(z)-.058,z],...sample(32,u=>glass(u*2-1,z)),[.856,shoulder(z)-.058,z]]
  })
  skin('Glass',cabin)
  skin('Paint',sample(24,t=>sample(32,u=>{const [x,y,z]=glass(2*u-1,-.265+(roof+.268)*t);return [x,y+.012,z]})))
  for(const s of [-1,1]) {
    pipe('Paint',sample(26,t=>glass(s*.944,start+(end-start)*t)),.038)
    pipe('Paint',sample(14,t=>glass(s*.91,roof+(end-roof)*t)),id===1?.06:.088)
    pipe('Rubber',[[s*.69,top-.1,roof-.17],[s*.77,1.01,roof-.2],[s*.86,.76,roof-.22]],.033)
    pipe('Carbon',[[s*.85,.81,-.72],[s*.984,.89,-.75],[s*1.064,.901,-.743]],.023)
    box('Paint',.21,.116,.17,s*1.094,.93,-.738,.056)
    box('Glass',.167,.083,.018,s*1.1,.93,-.657)
    box('Carbon',.11,.098,1.9,s*.964,.161,0,.03)
    pipe('Rubber',[[s*.866,.756,start+.19],[s*.98,.63,-.835],[s*.99,.26,-.72],[s*.989,.246,.55],[s*.998,.626,.742],[s*.87,.765,.75]],.007)
    box('Carbon',.03,.041,.16,s*.993,.644,.448,.015)
    for(const z of [-1.38,1.38]) {
      pipe('Carbon',sample(26,t=>{const v=z-.422*Math.cos(t*Math.PI);return [s*width(v)*.986,.368+.425*Math.sin(t*Math.PI),v]}),.018)
    }
    if(id!==1)for(let j=0;j<4;j++)box('Carbon',.028,.038,.275,s*1.006,.45+j*.053,.736,.009,-.15,.036*s)
    for(let j=0;j<6;j++)box('Carbon',.255,.023,.044,s*.453,shoulder(-1.74+j*.068)+.003,-1.74+j*.068,.009,.15)
    const lights=sample(16,t=>[s*(.45+.424*t),nose-.087+.115*t,-2.325+.334*t*t])
    pipe('Carbon',lights,.068)
    pipe('Head',lights.map(([x,y,z])=>[x,y+.032,z-.054]),.018)
    box('Carbon',.356,.165,.09,s*.708,.301,-2.311,.035,0,-s*.176)
    for(let j=0;j<3;j++)box('Metal',.272,.009,.026,s*.713,.256+j*.046,-2.36,.004,0,-s*.176)
    const y=trunk-.125
    if(id===2)for(const x of [.58,.81])add('Tail',new T.TorusGeometry(.084,.017,8,40),s*x,y,2.269)
    else {
      const light=sample(13,t=>[s*(.28+.65*t),y+.044*t+.08*t**6*(id===3?-1:1),2.267-.05*t**8])
      pipe('Tail',light,.021)
      pipe('Tail',light.slice(5).map(([x,y,z])=>[x,y-.058,z]),.009)
    }
    const exhaust=[.134,.707,.666,.24][id]
    add('Metal',new T.TorusGeometry(.087,.012,12,48),s*exhaust,.272,2.327)
    add('Rubber',new T.CylinderGeometry(.084,.087,.09,40),s*exhaust,.272,2.28,Math.PI/2)
    for(const x of [.39,.515,.866]) box('Carbon',.029,.214,.478,x*s,.208,2.1,.009,-.21)
    box('Wing',.054,.45,.14,s*.52,trunk+.206,1.969,.01,.264)
    box('Wing',.043,.183,.437,s*1.072,trunk+.422,2.016,.012,-.103)
    for(const [name,min,max] of [['Stripe',.05,.163],['Edge',.189,.206]]) {
      for(const [a,b] of [[-2.315,start],[-.257,roof],[end,2.217]])skin(name,sample(28,t=>sample(3,u=>{
        const z=a+t*(b-a),x=s*T.MathUtils.lerp(min,max,u)
        const y=a===-.257?glass(x/.68,z)[1]+.018:profile(x/(width(z)*1.14),z)[1]+.005
        return [x,y,z]
      })))
    }
  }
  box('Wing',2.151,.058,.315,0,trunk+.42,2.012,.021,-.1)
  box('Wing',2.15,.041,.042,0,trunk+.454,2.166)
  box('Carbon',1.886,.07,4.524,0,.142,-.016,.03)
  box('Carbon',1.91,.06,.305,0,.151,-2.26,.026)
  box('Rubber',.97,.21,.076,0,.306,-2.321,.035)
  box('Carbon',1.926,trunk-.445,.095,0,(trunk+.332)/2,2.178,.045)
  box('Carbon',1.864,.237,.212,0,.265,2.165,.06)
  box('Rubber',1.52,.167,.028,0,.51,2.242,.013)
  for(let j=0;j<5;j++)box('Carbon',1.5,.009,.021,0,.444+.034*j,2.258,.004)
  box('Tail',.237,.018,.032,0,.401,2.273)
  if(id===3)box('Tail',.62,.029,.031,0,trunk-.125,2.252)
  await save('body'+id)
}

// One reusable wheel assembly, local +X faces outwards.
const ring=(name,r,t,x)=>add(name,new T.TorusGeometry(r,t,10,64),x,0,0,0,Math.PI/2)
const hub=(name,r,l,x)=>add(name,new T.CylinderGeometry(r,r,l,64),x,0,0,0,0,Math.PI/2)
hub('Rubber',.355,.264,0)
for(const side of [-1,1]) {
  ring('Rubber',.331,.034,side*.122)
  ring('Rubber',.311,.006,side*.151)
  ring('Metal',.271,.013,side*.155)
}
for(let j=-2;j<=2;j++)ring('Rubber',.35,.015,j*.042)
hub('Carbon',.27,.034,.139)
hub('Disc',.222,.02,.159)
hub('Metal',.064,.061,.177)
for(let j=0;j<32;j++) {
  const t=2*Math.PI*j/32
  for(const r of [.167,.199])add('Carbon',new T.CylinderGeometry(.006,.006,.003,6),.17,r*Math.cos(t),r*Math.sin(t),0,0,Math.PI/2)
}
for(let j=0;j<5;j++) {
  const t=j*2*Math.PI/5
  add('Carbon',new T.CylinderGeometry(.009,.009,.008,6),.21,.042*Math.cos(t),.042*Math.sin(t),0,0,Math.PI/2)
  for(let i=0;i<3;i++) {
    const angles=i===1?[t,t+.26]:[t]
    for(const a of angles)box('Rim'+i,.018,[.039,.014,.064][i],.224,.191,-.155*Math.sin(a),.155*Math.cos(a),.006,a+(i===2?.27:0))
  }
}
await save('wheel')

// Tileable tangent-space asphalt grain, compressed with mipmaps for distant corners.
const size=512,data=new Uint8Array(size*size*4)
let seed=1407
function noise(){seed=seed*16807%2147483647;return seed/2147483647}
for(let i=0;i<data.length;i+=4) {
  const x=(noise()-.5)*.94,y=(noise()-.5)*.94
  data.set([128+x*127,128+y*127,128+Math.sqrt(1-x*x-y*y)*127,255],i)
}
const ktx=await encodeToKTX2(data,{imageDecoder:async data=>({data,width:size,height:size}),generateMipmap:true,isUASTC:true,isNormalMap:true,isPerceptual:false})
await writeFile('src/assets/aggregate.ktx2',ktx)
