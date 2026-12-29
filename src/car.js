import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import decoder from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url'
import wrapper from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url'
import transcoder from 'three/addons/libs/basis/basis_transcoder.wasm?url'
import basis from 'three/addons/libs/basis/basis_transcoder.js?url'
import aggregate from './assets/aggregate.ktx2?url'
import skyUrl from './assets/sky.png'
import wheelUrl from './assets/wheel.glb?url'
import { paints } from './career.js'

const bodyFiles=import.meta.glob('./assets/body*.glb',{query:'?url',import:'default',eager:true})
export async function loadAssets(renderer) {
  const files={'draco_decoder.wasm':decoder,'draco_wasm_wrapper.js':wrapper,'basis_transcoder.wasm':transcoder,'basis_transcoder.js':basis}
  const manager=new T.LoadingManager().setURLModifier(url=>files[url]??url)
  const draco=new DRACOLoader(manager).setWorkerLimit(2)
  const ktx=new KTX2Loader(manager).detectSupport(renderer).setWorkerLimit(1)
  const gltf=new GLTFLoader(manager).setDRACOLoader(draco)
  async function load(url) {
    const {scene}=await gltf.loadAsync(url)
    return Object.fromEntries(scene.children.map(mesh=>[mesh.name,mesh.geometry]))
  }
  const [bodies,wheel,normal,sky]=await Promise.all([
    Promise.all(Object.keys(bodyFiles).sort().map(file=>load(bodyFiles[file]))),load(wheelUrl),ktx.loadAsync(aggregate),new T.TextureLoader().loadAsync(skyUrl)])
  draco.dispose()
  ktx.dispose()
  sky.mapping=T.EquirectangularReflectionMapping
  sky.colorSpace=T.SRGBColorSpace
  normal.wrapS=normal.wrapT=T.RepeatWrapping
  normal.anisotropy=8
  const shade=document.createElement('canvas')
  shade.width=shade.height=128
  const ctx=shade.getContext('2d'),gradient=ctx.createRadialGradient(64,64,19,64,64,64)
  gradient.addColorStop(0,'#000e');gradient.addColorStop(1,'#0000')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
  const shadow=new T.CanvasTexture(shade)
  return {bodies,wheel,normal,sky,shadow}
}

const surface=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
export function createCar(assets,spec) {
  const root=new T.Group(),chassis=new T.Group(),wheels=[]
  const build=spec.build,metal=surface(0xacb6bd,.88,.2)
  const materials={
    Paint:new T.MeshPhysicalMaterial({color:paints[build.color],metalness:.5,roughness:.25,clearcoat:1,clearcoatRoughness:.085,side:T.DoubleSide}),
    Rubber:surface(0x0e0f13,.04,.85),Carbon:surface(0x12151b,.38,.32),Metal:metal,Disc:surface(0x797b81,.78,.37),
    Glass:surface(0x071122,.62,.095),Tail:new T.MeshBasicMaterial({color:0xff0710}),Head:new T.MeshBasicMaterial({color:0xf2fdff}),
    Stripe:surface(build.livery===1?0xf5f6fa:0x0b0d10,.4,.22),Edge:surface(build.livery===1?0x1b2638:0xffb423,.46,.18)
  }
  materials.Wing=build.wing===2?materials.Paint:materials.Carbon
  materials['Rim'+build.rim]=[metal,surface(0xe3ab58,.86,.28),surface(0x303744,.8,.26)][build.rim]
  function assemble(group,parts) {
    for(const [name,geometry] of Object.entries(parts)) {
      if(!materials[name] || (name==='Wing' && !build.wing) || (['Edge','Stripe'].includes(name)&&!build.livery))continue
      const obj=new T.Mesh(geometry,materials[name])
      obj.name=name
      obj.castShadow=group===chassis
      group.add(obj)
    }
  }
  root.add(chassis)
  assemble(chassis,assets.bodies[spec.id])
  const caliperGeometry=new T.BoxGeometry(.041,.21,.09)
  const caliperPaint=surface(0xe7341b,.46,.27)
  for(let i=0;i<4;i++) {
    const pivot=new T.Group(),wheel=new T.Group(),side=i%2?1:-1
    pivot.position.set(side*.892,.365,i<2?-1.38:1.38)
    assemble(wheel,assets.wheel)
    wheel.scale.x=side
    const caliper=new T.Mesh(caliperGeometry,caliperPaint)
    caliper.position.set(side*.172,.026,.184)
    pivot.add(wheel,caliper)
    root.add(pivot)
    wheels.push({pivot,wheel})
  }
  const shadow=new T.Mesh(new T.PlaneGeometry(3.45,6.55),new T.MeshBasicMaterial({map:assets.shadow,transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.02
  root.add(shadow)
  function pose(car,q) {
    root.position.set(car.x,q.y+.022,car.z)
    root.rotation.set(q.slope*Math.cos(car.angle),-Math.PI/2-car.yaw,-q.slope*Math.sin(car.angle),'YXZ')
    const [fl,fr,rl,rr]=car.wheels.map(w=>w.compression)
    chassis.position.y=-(fl+fr+rl+rr)*.25
    chassis.rotation.x=(rl+rr-fl-fr)/5.52
    chassis.rotation.z=(fl+rl-fr-rr)/3.62
    wheels.forEach(({pivot,wheel},i)=>{
      pivot.rotation.y=i<2?-car.steer:0
      pivot.position.y=.365+Math.max(0,car.wheels[i].compression-.04)*.42
      wheel.rotation.x=-car.wheels[i].spin
    })
    materials.Tail.color.setRGB(car.brake?5:1.32,car.brake?.085:.005,.012)
    materials.Disc.emissive.setRGB(car.heat**3*3,car.heat**4*.19,.004)
  }
  function dispose() {
    for(const mat of new Set([...Object.values(materials),caliperPaint,shadow.material]))mat.dispose()
    caliperGeometry.dispose();shadow.geometry.dispose()
    root.removeFromParent()
  }
  return {root,pose,dispose,paint:materials.Paint}
}
