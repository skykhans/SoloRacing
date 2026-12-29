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
  add(name,new T.TubeGeometry(path,Math.max(8,points.length+3),radius,7))
}
function skin(name,rows) {
  const groups=new Map(),n=rows[0].length
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++) {
    const a=i*n+j
    const part=typeof name==='function'?name(i,j):name
    if(!part)continue
    if(!groups.has(part))groups.set(part,[])
    groups.get(part).push(a,a+n,a+1,a+n,a+n+1,a+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3))
  geo.setIndex([...groups.values()].flat())
  geo.computeVertexNormals()
  for(const [part,indices] of groups){geo.setIndex(indices);add(part,geo)}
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
const {abs,sin,cos,PI}=Math
const mix=T.MathUtils.lerp
const bell=(x,w)=>Math.exp(-((x/w)**2))
// The scanned GT is built separately from its source GLB by scripts/gt.js.
for(let id=1;id<4;id++) {
  const top=[1.346,1.49,1.416,1.208][id],start=[-1.14,-1.29,-1.11,-1.55][id]
  const end=[1.79,2.035,1.66,1.32][id],roof=[.41,1.13,.69,.27][id]
  const nose=[.624,.7,.664,.529][id],trunk=[.998,1.042,.949,.891][id]
  const front=-2.34,rear=2.29
  // Wrap the entire fascia, including the light housings, around the corners of the body.
  function wrap(x,y,z){
    const r=abs(x),aft=z>0
    const round=(aft?.09:.13)*r*r+.19*r**10
    const inset=.024*bell(y-.57,.13)+.072*bell(y-.16,.12)
    return [x,y,z-Math.sign(z)*smooth(1.84,2.28,abs(z))*(round+inset)]
  }
  const width=z=>.966+.104*bell(z-1.38,.62)+.083*bell(z+1.38,.58)-.048*smooth(1.94,2.34,abs(z))
  const deck=z=>.817+(nose-.817)*(1-smooth(-2.61,-.91,z))+(trunk-.817)*smooth(.16,2.55,z)-.048*bell(z-front,.069)-.023*bell(z-rear,.043)
  const shoulder=z=>deck(z)+.145*bell(z+1.38,.49)+.06*bell(z-1.38,.49)+.038
  function upper(u,z){
    const v=abs(u),y=mix(deck(z),shoulder(z),smooth(.49,.84,v))
    return y-.028*v*v-.058*smooth(.88,1,v)+.012*bell(v-.55,.036)*smooth(.4,1.13,abs(z))-.031*bell(v-.69,.098)*bell(z+1.6,.74)
  }
  function edge(z){
    const h=abs(abs(z)-1.38)
    return .143+(1-smooth(.404,.466,h))*.218+Math.sqrt(Math.max(0,.414**2-h*h))
  }
  function sideX(y,z){
    const sill=smooth(.14,.36,y),door=bell(z-.1,.91)
    return width(z)-(.018+.045*door)*(1-sill)-.042*door*bell(y-.376,.142)+.012*bell(y-.705,.045)-.02*smooth(upper(1,z)-.054,upper(1,z),y)
  }
  const hf=(u,z)=>wrap(u*width(z)*.98,upper(u,z),z)
  const side=(s,y,z,bias=0)=>wrap(s*(sideX(y,z)+bias),y,z)
  const shell=sample(202,t=>{
    const z=mix(front,rear,t)
    const flank=s=>sample(15,k=>side(s,mix(upper(1,z),edge(z),k),z)).slice(1)
    return [...flank(-1).reverse(),...sample(52,k=>hf(2*k-1,z)),...flank(1)]
  })
  const doorPart=(s,material)=>(s<0?'Left':'Right')+material
  skin((i,j)=>{
    const [x,y,z]=shell[i][j]
    if(z<-.87 || z>.72)return 'Paint'
    if(j>=18 && j<64)return null
    if(y>.214 && z>-.87+.12*smooth(.55,.22+1,.99-y) && z<.72-.27*smooth(.15,.56,.7-y))return doorPart(Math.sign(x),'Paint')
    return 'Paint'
  },shell)
  box('Carbon',1.74,.09,2.24,0,.17,0)
  box('Carbon',1.71,.27,.38,0,.663,-.8,.073)
  box('Carbon',.26,.32,1.52,0,.32,0,.052)
  box('Metal',.16,.013,.31,0,.485,-.11)
  box('Carbon',.064,.139,.064,0,.55,-.12,.03)
  add('Rubber',new T.TorusGeometry(.174,.017,12,56),-.434,.727,-.49,-.39)
  box('Carbon',.322,.054,.041,-.434,.727,-.49)
  box('Metal',.07,.054,.043,-.434,.727,-.49)
  for(const s of [-1,1]){
    const x=s*.437
    box('Rubber',.54,.155,.61,x,.309,.113,.071)
    box('Carbon',.489,.566,.135,x,.601,.398,.066,-.24)
    box('Rubber',.318,.226,.139,x,.934,.475,.062,-.15)
    for(const a of [-1,1]){
      box('Rubber',.109,.49,.177,x+.2*a,.597,.33,.043,-.25)
      pipe('Paint',[[x+.212*a,.4,.23],[x+.212*a,.628,.286],[x+.195*a,.809,.336]],.007)
    }
    box(doorPart(s,'Carbon'),.076,.506,1.294,s*.854,.509,-.081,.038)
    box(doorPart(s,'Metal'),.064,.04,.29,s*.801,.604,-.23,.016)
    box(doorPart(s,'Rubber'),.107,.058,.845,s*.785,.462,-.082,.022)
    add(doorPart(s,'Rubber'),new T.CylinderGeometry(.092,.092,.035,32),s*.806,.38,-.526,0,0,PI/2)
  }
  for(const z of [front,rear])skin('Paint',sample(22,t=>sample(64,i=>{
    const u=i*2-1,y=mix(.143,upper(u,z),t)
    return wrap(u*sideX(y,z),y,z)
  })))
  // Continuous greenhouse, narrowing from the belt line to the roof rails.
  function windowPoint(u,z){
    const a=T.MathUtils.clamp((z-start)/(-.16-start),0,1),b=T.MathUtils.clamp((end-z)/(end-roof),0,1)
    const rise=Math.min(1-(1-a)**1.58,1-(1-b)**1.62)
    const base=deck(z)-.019+.033*(1-u*u)
    const x=(.883-.191*rise)*u
    const height=top-.033*((z-.15)/1.19)**2-base
    return [x,base+rise*height*(1-.137*u*u-.055*u**10),z]
  }
  const belt=(s,z)=>[s*.895,deck(z)-.032,z]
  const offset=(p,h)=>[p[0],p[1]+h,p[2]]
  const cabin=sample(92,t=>{
    const z=mix(start,end,t)
    const flank=s=>sample(8,k=>{
      const p=windowPoint(s,z),v=belt(s,z)
      return [mix(p[0],v[0],k)+s*.019*sin(PI*k),mix(p[1],v[1],k),z]
    }).slice(1)
    return [...flank(-1).reverse(),...sample(34,i=>windowPoint(i*2-1,z)),...flank(1)]
  })
  skin((i,j)=>{
    const z=cabin[i][0][2]
    return z>-.87 && z<Math.min(.72,roof-.045) && (j<8 || j>=42)?doorPart(j<8?-1:1,'Glass'):'Glass'
  },cabin)
  const roofStart=-.229
  skin('Paint',sample(22,t=>sample(30,i=>offset(windowPoint(i*2-1,mix(roofStart,roof,t)),.009))))
  for(let j=1;j<11;j++)pipe('Rubber',sample(10,i=>offset(windowPoint(i*1.57-.785,mix(roof,end,j/12)),.002)),.0017)
  const lampY=trunk-.161
  for(const s of [-1,1]){
    const rail=sample(29,t=>windowPoint(s,mix(start,end,t)))
    pipe('Paint',rail,.032)
    pipe('Rubber',sample(24,t=>windowPoint(s*.94,mix(start,end,t))),.006)
    pipe('Carbon',sample(23,t=>[s*.903,upper(.91,mix(start,end,t))+.006,mix(start,end,t)]),.012)
    const pillar=roof-.045
    pipe('Carbon',[windowPoint(s,pillar),[s*.825,(top+deck(pillar))/2-.058,pillar-.066],[s*.899,deck(pillar),pillar-.128]],.031)
    skin('Paint',sample(24,t=>{
      const z=mix(roof,end,t),lower=mix(roof+.47,end,t)
      return [offset(windowPoint(s*.835,z),.008),offset(windowPoint(s,z),.016),[s*.901,deck(lower)+.028,lower],[s*.935,deck(lower)-.022,lower]]
    }))
    pipe(doorPart(s,'Carbon'),[[s*.858,.814,-.747],[s*.966,.899,-.769],[s*1.069,.916,-.766]],.021)
    box(doorPart(s,'Carbon'),.226,.097,.159,s*1.069,.928,-.736,.046,0,-s*.21)
    box(doorPart(s,'Paint'),.23,.077,.146,s*1.068,.957,-.746,.039,0,-s*.21)
    box(doorPart(s,'Metal'),.174,.076,.018,s*1.078,.935,-.66,.007,0,-s*.21)
    skin('Carbon',sample(36,t=>{
      const z=mix(-.928,.928,t),w=width(z)
      return [[s*(w-.083),.21,z],[s*(w+.017),.148,z],[s*(w+.014),.112,z],[s*.83,.109,z]]
    }))
    const door=new T.CatmullRomCurve3([[.818,-.87],[.672,-.873],[.41,-.812],[.27,-.753],[.232,-.62],[.23,.35],[.322,.578],[.734,.725],[.878,.725]].map(([y,z])=>new T.Vector3(0,y,z)))
    pipe(doorPart(s,'Rubber'),door.getPoints(78).map(({y,z})=>side(s,y,z,.002)),.0035)
    pipe(doorPart(s,'Metal'),sample(8,t=>side(s,.717,.357+t*.156,.009)),.012)
    pipe('Rubber',sample(24,t=>hf(s*(.567+.064*t),mix(front+.088,start,t))),.004)
    for(const center of [-1.38,1.38]){
      const lip=sample(62,t=>{
        const z=center-.459+.918*t,y=edge(z)
        return [side(s,y+.016,z),side(s,y,z,.01),side(s,y-.013,z,.006),[s*.81,y-.013,z]]
      })
      skin('Carbon',lip);pipe('Paint',lip.map(r=>r[1]),.009)
    }
    // Dark lens, double light guides, short diagonal return at the outer edge.
    const tail=(t,k,d=0)=>wrap(s*(.176+.74*t-.047*k*t**5),lampY+.028*t+.068*k+.046*t**6,rear+.013+d)
    skin('Lens',sample(40,t=>sample(6,i=>tail(t,i*2-1))))
    if(id===2) {
      for(const x of [.545,.793])pipe('Tail',sample(40,t=>wrap(s*(x+.079*cos(PI*2*t)),lampY+.016+.073*sin(PI*2*t),rear+.037)),.014)
    }else{
      for(const k of [-.55,.55])pipe('Tail',sample(27,t=>tail((k<0?.15:.025)+t*(k<0?.8:.925),k,.017)),.011)
      pipe('Tail',sample(8,i=>tail(.95,i*1.1-.55,.017)),.011)
    }
    pipe('Rubber',sample(32,t=>wrap(s*(.439+.137*t),mix(trunk-.024,.566,t),rear+.003)),.003)
    pipe('Tail',sample(12,t=>wrap(s*(.691+t*.187),.459+.025*t,rear+.011)),.009)
    const exhaust=[.69,.68,.684,.226][id]
    for(const x of [exhaust-.083,exhaust+.083]){
      const [a,b,c]=wrap(s*x,.252,rear+.049)
      add('Metal',new T.TorusGeometry(.068,.009,12,44),a,b,c)
      add('Rubber',new T.CylinderGeometry(.066,.066,.124,40),a,b,c-.063,PI/2)
    }
    for(const x of [.127,.251,.387])box('Carbon',.02,.138,.38,x*s,.183,2.113,.006,-.144)
    // Recesses follow the curved front panel, including each daytime running light.
    const lens=(t,h,d=0)=>wrap(s*(.442+.444*t-.028*h),nose-.13+.084*t+.056*h,front-.014-d)
    skin('Glass',sample(28,t=>sample(5,k=>lens(t,k*2-1))))
    pipe('Head',sample(25,t=>lens(.048+.891*t,.61,.012)),.011)
    for(let j=0;j<3;j++)pipe('Head',sample(5,t=>lens(.298+.214*j+.086*t,-.255,.009)),.014)
    const air=(t,h,d=0)=>wrap(s*(.584+.289*t+.052*h),.283+.093*h+.018*t,front-.015-d)
    skin('Rubber',sample(24,t=>sample(8,k=>air(t,k*2-1))))
    for(const k of [-.63,-.18,.27,.72])pipe('Carbon',sample(12,t=>air(t,k,.014)),.012)
    const rise=id===3?.29:.206
    skin('Wing',sample(5,i=>{
      const y=trunk-.055+i*(rise+.055),x=s*(.57+.068*i),z=1.928+i*.081
      return [[x-.023,y,z-.084],[x+.023,y,z-.084],[x+.023,y,z+.075],[x-.023,y,z+.075],[x-.023,y,z-.084]]
    }))
    box('Wing',.022,.111,.258,s*.982,trunk+rise+.056,2.002,.009,-.16)
    for(const [name,min,max] of [['Stripe',.05,.163],['Edge',.189,.206]]) {
      for(const [a,b] of [[front+.006,start],[roofStart,roof],[end,rear-.006]])skin(name,sample(32,t=>sample(3,u=>{
        const z=mix(a,b,t),x=s*mix(min,max,u)
        return a===roofStart?offset(windowPoint(x/.692,z),.013):offset(hf(x/(width(z)*.98),z),.004)
      })))
    }
  }
  skin('Wing',sample(48,i=>{
    const u=2*i-1,x=u*.984,y=trunk+(id===3?.29:.206)+.049*u**4,z=2.031-.043*u*u
    return [[x,y,z-.125],[x,y+.029,z-.112],[x,y+.049,z+.106],[x,y+.043,z+.126],[x,y+.014,z+.081],[x,y,z-.125]]
  }))
  box('Carbon',1.693,.042,3.987,0,.142,-.016,.019)
  skin('Carbon',sample(52,i=>{
    const u=i*2-1,x=u*.963
    return [[x,.146,-1.924],wrap(x,.166,front-.077),wrap(x,.121,front-.079),[x,.12,-1.91]]
  }))
  skin('Rubber',sample(36,i=>sample(12,t=>wrap((2*i-1)*(.548-.101*t),.176+(nose-.383)*t,front-.016))))
  for(let j=0;j<7;j++)pipe('Carbon',sample(24,i=>wrap((2*i-1)*(.526-.014*j),.197+(nose-.412)*j/7,front-.025)),.008)
  skin('Carbon',sample(54,i=>{
    const u=i*2-1,x=u*.949,y=.41-.083*u**6
    return [wrap(.89*x,y+.019,rear+.004),wrap(.91*x,y,rear+.028),wrap(x,.147,rear+.047),[x,.114,1.914]]
  }))
  pipe('Carbon',sample(42,i=>wrap((i*2-1)*.576,.533+.033*(2*i-1)**4,rear+.004)),.003)
  for(let j=-1;j<=1;j++)pipe('Metal',[[.036*j-.016,lampY-.026,rear+.005],[.036*j+.016,lampY+.026,rear+.006]],.009)
  box('Rubber',.437,.128,.038,0,.523,rear+.007)
  box('Plate',.404,.102,.014,0,.523,rear+.033)
  if(id===3)pipe('Tail',sample(12,i=>wrap(.376*i-.188,lampY+.036,rear+.033)),.011)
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
hub('Metal',.066,.052,.177)
hub('Carbon',.032,.012,.208)
hub('Metal',.019,.013,.21)
for(let j=0;j<32;j++) {
  const t=2*Math.PI*j/32
  for(const r of [.167,.199])add('Carbon',new T.CylinderGeometry(.006,.006,.003,6),.17,r*Math.cos(t),r*Math.sin(t),0,0,Math.PI/2)
}
for(let j=0;j<5;j++) {
  const t=j*2*Math.PI/5
  add('Carbon',new T.CylinderGeometry(.009,.009,.008,6),.21,.042*Math.cos(t),.042*Math.sin(t),0,0,Math.PI/2)
  for(let i=0;i<3;i++) {
    const angles=i===2?[t]:[t,t+(i===1?.31:.155)]
    for(const a of angles)box('Rim'+i,.018,[.021,.016,.053][i],.224,.191,-.155*Math.sin(a),.155*Math.cos(a),.006,a+(i===2?.27:i===0?(a===t?.081:-.081):.09))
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
