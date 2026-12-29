import sunsetUrl from './assets/sunset.png'
import {texture} from './scenery.js'
import driverUrl from './assets/driver.glb?url'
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
    return Object.fromEntries(scene.children.map(mesh=>[mesh.name,mesh]))
  }
  const [bodies,wheel,normal,sky,sunset]=await Promise.all([
    Promise.all(Object.keys(bodyFiles).sort().map(file=>load(bodyFiles[file]))),load(wheelUrl),ktx.loadAsync(aggregate),new T.TextureLoader().loadAsync(skyUrl),new T.TextureLoader().loadAsync(sunsetUrl)])
  draco.dispose()
  ktx.dispose()
  async function loadDriver() {
    const decoder=new DRACOLoader(manager).setWorkerLimit(1)
    try {
      const {scene}=await new GLTFLoader(manager).setDRACOLoader(decoder).loadAsync(driverUrl)
      scene.getObjectByName('Driver').material.map.anisotropy=8
      return scene
    } finally {decoder.dispose()}
  }
  sunset.mapping=T.EquirectangularReflectionMapping;sunset.colorSpace=T.SRGBColorSpace
  const plates=bodies.map((body,id)=>texture(512,128,(ctx,w,h)=>{
    ctx.fillStyle='#0d2852';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#d8e3ff';ctx.lineWidth=6;ctx.strokeRect(6,6,w-12,h-12)
    ctx.fillStyle='#ffffff';ctx.font='bold 94px Microsoft YaHei, sans-serif';ctx.textAlign='center';ctx.fillText(['京 A·620RS','京 B·235KT','京 C·415VX','京 D·817LM'][id],256,97,469)
  }))
  for(const [id,body] of bodies.entries()){
    const pos=body.Plate.geometry.attributes.position,uv=[]
    for(let i=0;i<pos.count;i++)uv.push(.5+pos.getX(i)/.405,.5+(pos.getY(i)-(id===0 ? .581 : .523))/.103)
    body.Plate.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  }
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
  const gtWheel={...wheel,Rim0:bodies[0].Spokes}
  delete bodies[0].Spokes
  return {bodies,gtWheel,wheel,normal,sky,shadow,loadDriver,sunset,plates}
}

const surface=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
// Use the scan's red pigment as the mask so the grille, carbon and lights keep their original colours.
function gtFinish(paint,source,build) {
  const {map,normalMap,roughnessMap,metalnessMap}=source
  Object.assign(paint,{map,normalMap,roughnessMap,metalnessMap,metalness:1,roughness:1})
  paint.normalScale.set(.38,-.38)
  paint.onBeforeCompile=shader=>{
    shader.uniforms.gtLivery={value:build.livery}
    shader.vertexShader='varying vec3 gtPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ngtPosition=position;')
    shader.fragmentShader='varying vec3 gtPosition; uniform int gtLivery;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`vec3 original=texture2D(map,vMapUv).rgb;
        float mask=smoothstep(.025,.12,original.r-max(original.g,original.b)*1.65);
        vec3 tint=diffuseColor.rgb;
        float x=abs(gtPosition.x);
        if(gtLivery!=0 && gtPosition.y>.52 && x>.048 && x<.206){
          bool stripe=x<.163;
          if(stripe || x>.186) tint=gtLivery==1 ? (stripe?vec3(.94):vec3(.012)) : (stripe?vec3(.005):vec3(1.,.46,.02));
        }
        diffuseColor.rgb=mix(original,tint*(.5+.9*original.r),mask);
        if(gtPosition.z < -1.82 && gtPosition.y>.42 && x>.4)
          totalEmissiveRadiance+=vec3(2.1,2.32,2.52)*smoothstep(.35,.82,original.g);`)
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(max(.31,roughnessFactor),.19,mask);')
      .replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.51,mask);')
  }
}
export function createCar(assets,spec) {
  const root=new T.Group(),chassis=new T.Group(),wheels=[]
  const build=spec.build,metal=surface(0xacb6bd,.88,.2)
  const materials={
    Paint:new T.MeshPhysicalMaterial({color:paints[build.color],metalness:.59,roughness:.183,clearcoat:.76,clearcoatRoughness:.078,side:T.DoubleSide}),
    Rubber:surface(0x0e0f13,.04,.85),Carbon:surface(0x12151b,.38,.32),Metal:metal,Disc:surface(0x797b81,.78,.37),
    Lens:surface(0x410612,.47,.16),Plate:new T.MeshBasicMaterial({map:assets.plates[spec.id]}),
    Glass:surface(0x323e50,.94,.079),Tail:new T.MeshBasicMaterial({color:new T.Color(2.1,.009,.004)}),Head:new T.MeshBasicMaterial({color:new T.Color(2.15,2.43,2.57)}),
    Stripe:surface(build.livery===1?0xf5f6fa:0x0b0d10,.4,.22),Edge:surface(build.livery===1?0x1b2638:0xffb423,.46,.18)
  }
  const gt=spec.id===0
  if(gt)gtFinish(materials.Paint,assets.bodies[0].Paint.material,build)
  materials.Paint.envMapIntensity=1.2
  Object.assign(materials.Glass,{envMapIntensity:1.42,transparent:true,opacity:.72,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  const doors=[-1,1].map(side=>{
    const hinge=new T.Group(),panel=new T.Group()
    hinge.position.set(side*(gt ? .86 : .935),0,gt?-.531:-.87)
    panel.position.copy(hinge.position).negate()
    hinge.add(panel);chassis.add(hinge)
    return {side,hinge,panel}
  })
  const panels=[]
  materials.Wing=build.wing===2 ? (gt?surface(paints[build.color],.59,.183):materials.Paint) : materials.Carbon
  materials['Rim'+build.rim]=[metal,surface(0xe3ab58,.86,.28),surface(0x303744,.8,.26)][build.rim]
  function assemble(group,parts) {
    for(const [part,{geometry}] of Object.entries(parts)) {
      const name=part.replace(/^(Left|Right)/,'')
      if(!materials[name] || (name==='Wing' && !build.wing) || (['Edge','Stripe'].includes(name)&&!build.livery))continue
      const obj=new T.Mesh(geometry,materials[name])
      obj.name=name
      obj.castShadow=group===chassis
      if(part!==name)doors[part.startsWith('Left')?0:1].panel.add(obj)
      else group.add(obj)
      if(group===chassis)panels.push({obj,geometry})
    }
  }
  root.add(chassis)
  assemble(chassis,assets.bodies[spec.id])
  const caliperGeometry=new T.BoxGeometry(.024,.185,.072)
  const caliperPaint=surface(0xe7341b,.46,.27)
  for(let i=0;i<4;i++) {
    const pivot=new T.Group(),wheel=new T.Group(),side=i%2?1:-1
    pivot.position.set(side*(gt ? .813 : .892),.365,i<2?-1.38:1.38)
    assemble(wheel,gt?assets.gtWheel:assets.wheel)
    wheel.scale.x=side
    const caliper=new T.Mesh(caliperGeometry,caliperPaint)
    caliper.position.set(side*.168,.026,.158)
    pivot.add(wheel,caliper)
    root.add(pivot)
    wheels.push({pivot,wheel})
  }
  const shadow=new T.Mesh(new T.PlaneGeometry(3.87,7.6),new T.MeshBasicMaterial({map:assets.shadow,transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.02
  root.add(shadow)
  let dent=''
  function deform(car){
    const key=car.damage?[car.damage,car.hitX,car.hitZ].join('/') : ''
    if(key===dent)return
    dent=key
    for(const {obj,geometry} of panels){
      if(obj.geometry!==geometry)obj.geometry.dispose()
      obj.geometry=geometry
      if(!dent)continue
      const deformed=geometry.clone(),pos=deformed.attributes.position
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i)
        const depth=x*car.hitZ-z*car.hitX*.46
        const crush=car.damage*T.MathUtils.smoothstep(depth,.54,1.01)*(.84+.16*Math.sin(33*y+14*x+7*z))
        pos.setXYZ(i,x-car.hitZ*.24*crush,y+.067*crush*Math.cos(28*x+16*z),z+car.hitX*.42*crush)
      }
      deformed.computeVertexNormals();obj.geometry=deformed
    }
  }
  function pose(car,doorAngle=0) {
    root.rotation.set(car.roll,-car.yaw,car.pitch,'YXZ')
    root.rotateY(-Math.PI/2)
    root.position.set(car.x,car.y,car.z);root.translateY(-.51)
    shadow.visible=car.grounded>=3
    shadow.position.y=.028+car.wheels.reduce((sum,w)=>sum+w.compression,0)/4
    for(const {side,hinge} of doors)hinge.rotation.y=side*Math.max(0,doorAngle*side)
    deform(car)
    wheels.forEach(({pivot,wheel},i)=>{
      pivot.rotation.y=i<2?-car.steer:0
      pivot.position.y=.365+car.wheels[i].compression
      wheel.rotation.x=-car.wheels[i].spin
    })
    materials.Tail.color.setRGB(car.brake?5:2.1,car.brake?.135:.009,.004)
    materials.Disc.emissive.setRGB(car.heat**3*3,car.heat**4*.19,.004)
  }
  function dispose() {
    for(const mat of new Set([...Object.values(materials),caliperPaint,shadow.material]))mat.dispose()
    for(const {obj,geometry} of panels)if(obj.geometry!==geometry)obj.geometry.dispose()
    caliperGeometry.dispose();shadow.geometry.dispose()
    root.removeFromParent()
  }
  return {root,pose,dispose,paint:materials.Paint,glass:materials.Glass}
}
