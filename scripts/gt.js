import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import { MeshoptSimplifier } from 'meshoptimizer'
import jpeg from 'jpeg-js'

// Convert the single scanned GT shell into moving parts in the game's -Z forward frame.
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
  'draco3d.encoder': await draco.createEncoderModule(),
})
const doc = await io.read(process.argv[2]), root = doc.getRoot(), scene = root.listScenes()[0]
const source = root.listMeshes()[0], primitive = source.listPrimitives()[0], material = primitive.getMaterial()
const positions = primitive.getAttribute('POSITION').getArray(), normals = primitive.getAttribute('NORMAL').getArray()
const uv = primitive.getAttribute('TEXCOORD_0').getArray(), indices = primitive.getIndices().getArray()
const image = jpeg.decode(material.getBaseColorTexture().getImage(), { useTArray: true, maxMemoryUsageInMB: 1024 })
const { abs, hypot, max } = Math
const parts = new Map()
const wheelCut = new Uint8Array(positions.length / 3)
// Original axle centres are +349 and -297 mm. The physics wheelbase is 2.76 m.
const zScale = 2.76 / 646
const Z = z => (26 - z) * zScale
const Y = y => y < 96 ? y * .365 / 96 : .365 + (y - 96) * .0044
const X = x => x * .00429
function part(a,b,c) {
  const mid = k => (positions[a*3+k]+positions[b*3+k]+positions[c*3+k]) * (1000/3)
  const x = mid(0), w = abs(x), y = mid(1), z = mid(2)
  const axle = abs(z-26)-323
  if (w > 132 && hypot(axle,max(0,y-96)) < 101) {
    wheelCut[a] = wheelCut[b] = wheelCut[c] = 1
    return null
  }
  if (z < -423 && y > 246 && (w > 125 || z < -475 || y > 260)) return 'Wing'
  const door = w > 130 && y > 68 && y < 303 && z < 151 - max(0,y-235)*1.84 && z > -149 + max(0,178-y)*.55
  const prefix = door ? (x > 0 ? 'Left' : 'Right') : ''
  // Windows and painted panels share a single material in the scan. Read its original UV colour.
  if (y > 220 && w < 172 && z > -280 && z < 224) {
    const u = (uv[2*a]+uv[2*b]+uv[2*c])/3, v = (uv[2*a+1]+uv[2*b+1]+uv[2*c+1])/3
    const i = 4*(Math.floor(v*image.height)*image.width+Math.floor(u*image.width))
    if (image.data[i] < 65 && image.data[i+1] < 64) return prefix+'Glass'
  }
  if (z < -183 && z > -392 && y > 253 && w < 100 + 0.085*(-z-183)) return 'Glass'
  return prefix+'Paint'
}
for (let i=0;i<indices.length;i+=3) {
  const a=indices[i], b=indices[i+1], c=indices[i+2], name=part(a,b,c)
  if (!name) continue
  if (!parts.has(name)) parts.set(name,[])
  parts.get(name).push(a,b,c)
}
for (let i=0;i<positions.length;i+=3) {
  positions[i] = X(-positions[i]*1000)
  positions[i+1] = Y(positions[i+1]*1000)
  positions[i+2] = Z(positions[i+2]*1000)
  // Project just the cut perimeter to a circular arch to remove sawtooth edges.
  if (wheelCut[i/3] && abs(positions[i])>.605) {
    const side = Math.sign(positions[i+2]), dz = positions[i+2] - 1.38 * side
    const dy = max(0,positions[i+1]-.365), k = .42/max(.40,hypot(dz,dy))
    positions[i+2] = 1.38*side + dz*k
    if (dy) positions[i+1] = .365 + dy*k
  }
  normals[i] *= -1
  normals[i+2] *= -1
}
function attribute(data,type) {
  return doc.createAccessor().setBuffer(root.listBuffers()[0]).setArray(data).setType(type)
}
function emit(name,index,p,n,tex) {
  const prim=doc.createPrimitive().setIndices(attribute(index,'SCALAR'))
    .setAttribute('POSITION',attribute(p,'VEC3')).setAttribute('NORMAL',attribute(n,'VEC3'))
  if(tex) prim.setAttribute('TEXCOORD_0',attribute(tex,'VEC2')).setMaterial(material)
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
  console.log(name,index.length/3)
}
await MeshoptSimplifier.ready
for (const [name,triangles] of parts) {
  const target = 3*Math.floor(triangles.length*.034)
  const [index]=MeshoptSimplifier.simplify(new Uint32Array(triangles),positions,3,target,.00065,['Sparse'])
  const [remap,count]=MeshoptSimplifier.compactMesh(index)
  function compact(array,size) {
    const data=new Float32Array(count*size)
    for(let i=0;i<remap.length;i++) if(remap[i]!==0xffffffff)
      for(let j=0;j<size;j++) data[remap[i]*size+j]=array[i*size+j]
    return data
  }
  emit(name,index,compact(positions,3),compact(normals,3),compact(uv,2))
}
root.listNodes()[0].dispose()
source.dispose()
primitive.dispose()
for(const attr of root.listAccessors()) if(attr.listParents().length===1) attr.dispose()

// Replace the baked plate and tail lamps with working components, and fill the hollow cabin.
const fittings = new Map()
function add(name,geometry) {
  if(!fittings.has(name)) fittings.set(name,[])
  fittings.get(name).push(geometry.index?geometry.toNonIndexed():geometry)
}
function box(name,w,h,d,x,y,z,tilt=0) {
  add(name,new RoundedBoxGeometry(w,h,d,2,.014).rotateX(tilt).translate(x,y,z))
}
box('Rubber',.446,.154,.043,0,.581,Z(-532))
box('Plate',.404,.102,.014,0,.581,Z(-539))
box('Carbon',1.55,.086,2.14,0,.159,0)
box('Carbon',1.63,.305,.398,0,.693,-.712)
box('Carbon',1.56,.74,.18,0,.549,.908)
box('Carbon',.225,.272,1.26,0,.336,-.045)
add('Rubber',new T.TorusGeometry(.174,.018,10,48).rotateX(-.37).translate(-.437,.73,-.49))
for(const side of [-1,1]) {
  const seat=side*.437, door=side<0?'Left':'Right'
  box('Rubber',.55,.13,.58,seat,.258,.12)
  box('Carbon',.495,.544,.14,seat,.609,.409,-.23)
  box('Rubber',.31,.217,.139,seat,.949,.498,-.18)
  box(door+'Carbon',.082,.511,1.08,side*.795,.521,.024)
  box(door+'Metal',.072,.038,.241,side*.733,.597,-.14)
  for(const z of [-1.38,1.38]) {
    add('Rubber',new T.CylinderGeometry(.379,.379,.064,60).rotateZ(Math.PI/2).translate(side*.582,.439,z))
    add('Rubber',new T.CylinderGeometry(.437,.437,.36,60,1,true,0,Math.PI).rotateZ(Math.PI/2).translate(side*.765,.365,z))
  }
  // Sweep a closed lens over the measured rear quarter panel, tapering towards each end.
  const profile = new T.CatmullRomCurve3([[96,517],[110,514],[125,507],[140,498],[155,489],[170,476],[181,465]]
    .map(([x,z])=>new T.Vector3(X(x),Y(201)+.00033*(x-125),Z(-z))))
  function lamp(name, offset, height, depth, inset) {
    const p=[],index=[]
    for(let i=0;i<=40;i++) {
      const t=inset+(1-2*inset)*i/40, v=profile.getPoint(t)
      const k=.57+.43*Math.sin(t*Math.PI)**.52
      for(const [h,d] of [[-1,0],[-1,depth],[1,depth],[1,0]]) {
        const x=side*(v.x+.019*h*(t-.45))
        p.push(x,v.y+(offset+height*h)*k,v.z+d-(name==='Lens' ? .058 : .01))
      }
      if(!i)continue
      for(let j=0;j<4;j++) {
        const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4
        index.push(a,b,a+4,b,b+4,a+4)
      }
    }
    index.push(0,1,2,0,2,3,160,162,161,160,163,162)
    if (side > 0) index.reverse() // Mirror the triangle winding with the lamp.
    const g = new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3)).setIndex(index)
    g.computeVertexNormals()
    add(name,g)
  }
  lamp('Lens',0,.073,.073,0)
  lamp('Tail',.028,.011,.031,.046)
  lamp('Tail',-.029,.011,.031,.078)
}
// A paired spoke pattern matching the stock wheel, relative to its own axle.
for(let i=0;i<5;i++) {
  const angle=2*Math.PI*i/5
  for(const side of [-1,1]) {
    const spoke=new RoundedBoxGeometry(.021,.022,.218,2,.005)
    spoke.rotateY(-.141).rotateX(side*.196).translate(.175,-side*.037,.155).rotateX(angle)
    add('Spokes',spoke)
  }
}
for(const [name,shapes] of fittings) {
  const g=mergeGeometries(shapes), p=g.attributes.position
  emit(name,Uint32Array.from({length:p.count},(_,i)=>i),p.array,g.attributes.normal.array)
}
doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({quantizePosition:16,quantizeNormal:12,quantizeTexcoord:15})
await io.write('src/assets/body0.glb',doc)
