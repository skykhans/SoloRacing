import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import * as T from 'three'
import { cityScene } from './cityView.js'
import { CSM } from 'three/addons/csm/CSM.js'
import { loadAssets,createCar } from './car.js'
import { createScenery } from './scenery.js'
import { postProcess,racingLine,particles } from './effects.js'

function cockpit(camera) {
  const dash=new T.Group(),wheel=new T.Group()
  const trim=(color,metalness=.15,roughness=.52)=>new T.MeshStandardMaterial({color,metalness,roughness})
  const black=trim(0x18191e),gray=trim(0x767a82,.77,.28),rim=trim(0x24252b),leather=trim(0x332f30)
  const light=new T.MeshBasicMaterial({color:0xfa2438})
  function box(parent,mat,x,y,z,w,h,l) {
    const m=new T.Mesh(new RoundedBoxGeometry(w,h,l,2,.024),mat)
    m.position.set(x,y,z);parent.add(m);return m
  }
  box(dash,black,0,-.66,-1.24,4,.72,.36)
  box(dash,gray,0,-.407,-1.037,3,.016,.04)
  box(dash,light,0,-.422,-1.033,3,.004,.04)
  for(const s of [-1,1]){
    for(let j=0;j<2;j++){
      const x=s*(.375+.173*j)
      const vent=new T.Mesh(new T.TorusGeometry(.069,.007,10,42),gray)
      vent.position.set(x,-.325,-1);dash.add(vent)
      box(dash,black,x,-.325,-1.03,.14,.142,.04)
      for(let k=-3;k<=3;k++)box(dash,rim,x,-.325+k*.016,-.997,.122-Math.abs(k)**2*.004,.01,.023)
      box(dash,gray,x,-.325,-.982,.042,.009,.01)
    }
    box(dash,leather,s*.65,-.288,-1.13,.72,.079,.22).rotation.z=s*.1
    box(dash,rim,s*.24,-.30,-1,.042,.17,.15).rotation.z=s*.24
  }
  for(const s of [-1,1])box(dash,black,s*.85,.03,-1,.084,1.83,.15).rotation.z=s*.29
  box(dash,black,0,.67,-1,3,.23,.21)
  const display=document.createElement('canvas');display.width=512;display.height=160
  const map=new T.CanvasTexture(display),ctx=display.getContext('2d')
  map.colorSpace=T.SRGBColorSpace
  const panel=new T.Mesh(new T.PlaneGeometry(.412,.13),new T.MeshBasicMaterial({map}))
  panel.position.set(0,-.27,-.991);dash.add(panel)
  box(dash,black,0,-.28,-1.016,.46,.212,.045)
  wheel.position.set(0,-.477,-.666)
  wheel.rotation.x=-.27
  wheel.add(new T.Mesh(new T.TorusGeometry(.23,.024,12,64),black))
  box(wheel,gray,0,0,0,.43,.058,.027)
  box(wheel,black,0,0,.014,.418,.047,.023)
  box(wheel,black,0,0,0,.151,.117,.06)
  for(let i=-1;i<=1;i++)box(wheel,gray,i*.018,0,.033,.011,.039,.007).rotation.z=-.45
  for(const s of [-1,1]){
    box(wheel,gray,s*.052,-.126,0,.026,.189,.031).rotation.z=s*.31
    for(let i=0;i<3;i++)box(wheel,i===0?light:gray,s*(.098+i*.026),.002,.029,.019,.016,.008)
    const palm=new T.Mesh(new T.SphereGeometry(1,20,14),leather)
    palm.scale.set(.053,.074,.042);palm.position.set(s*.234,.047,.035);wheel.add(palm)
    for(let j=0;j<4;j++)box(wheel,rim,s*(.236-j*.006),.024+j*.024,.052,.081,.026,.042).rotation.z=s*.24
    box(wheel,black,s*.192,.047,.078,.043,.093,.04).rotation.z=s*.48
    box(wheel,rim,s*.275,-.103,.039,.108,.273,.09).rotation.z=s*.31
    box(wheel,light,s*.245,-.042,.049,.116,.014,.096).rotation.z=s*.31
  }
  box(wheel,light,0,.229,0,.016,.052,.052)
  dash.add(wheel);camera.add(dash)
  return {dash,update(p){
    wheel.rotation.z=-p.steer*4
    ctx.fillStyle='#161921';ctx.fillRect(0,0,512,160)
    ctx.fillStyle='white';ctx.font='bold 84px Arial';ctx.textAlign='center'
    ctx.fillText(Math.round(p.speed*3.6),246,108)
    ctx.font='bold 25px Arial';ctx.fillText('KM/H',246,143);ctx.fillText(Math.round(p.rpm)+' RPM',405,78)
    ctx.font='bold 64px Arial';ctx.fillStyle='#ff4450';ctx.fillText(p.gear<0?'R':Math.round(p.gear),66,96)
    for(let i=0;i<38;i++){
      ctx.fillStyle=i/38>p.rpm/p.spec.redline?'#303544':i>32?'#ff304d':'#50efbf'
      ctx.fillRect(12+i*13,6,10,17)
    }
    ctx.font='bold 18px Arial';ctx.fillStyle='#adb4c2';ctx.fillText(p.spec.name,404,114)
    ctx.fillText(p.spec.drive,67,130)
    map.needsUpdate=true
  }}
}
function disposeScene(scene,assets) {
  const materials=new Set(),geometry=new Set()
  scene.traverse(obj=>{
    if(obj.isSkinnedMesh){obj.skeleton.dispose();return}
    if(obj.geometry)geometry.add(obj.geometry)
    if(Array.isArray(obj.material))obj.material.forEach(m=>materials.add(m))
    else if(obj.material)materials.add(obj.material)
    if(obj.isInstancedMesh)obj.dispose()
    obj.shadow?.dispose()
  })
  for(const g of geometry)g.dispose()
  for(const m of materials){if(m.map!==assets.shadow&&!assets.plates.includes(m.map))m.map?.dispose();m.roughnessMap?.dispose();m.dispose()}
  scene.clear()
}
function lighting(scene,assets,weather,street) {
  const colors=[0xb5d4ec,street?0xea927b:0xe9a476,0x101728,0x899dae]
  scene.fog=new T.FogExp2(colors[weather])
  const panorama=weather===1?assets.sunset:assets.sky
  scene.environment=panorama
  const sky=new T.Mesh(new T.SphereGeometry(950,48,28),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{sky:{value:assets.sky},sunset:{value:assets.sunset},phase:{value:weather}},
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:`uniform sampler2D sky,sunset;uniform float phase;varying vec3 ray;
      vec3 atmosphere(vec3 n,int weather){
        vec2 uv=vec2(atan(n.z,n.x)*.159155+.5,asin(n.y)*.31831+.5);
        if(weather==1)uv.y=.441+.166*(1.-smoothstep(.7,1.,n.x))+asin(n.y)*.5;
        vec3 c=weather==1?texture2D(sunset,uv).rgb:texture2D(sky,uv).rgb;
        float k=dot(c,vec3(.28,.62,.1));
        if(weather==1){
          float d=length(n-normalize(vec3(1.,.044,0.)));
          c=mix(c,vec3(.69,.32,.27),.45*(1.-smoothstep(.0,.24,n.y))*(1.-smoothstep(.6,1.,n.x))) *1.16+vec3(2.3,.87,.17)*pow(max(0.,1.-d),18.);
        }
        if(weather==2)c=c*vec3(.032,.049,.108)+vec3(.006,.008,.028);
        if(weather==3)c=vec3(.37,.46,.56)*(.2+k*.81);
        return c;
      }
      void main(){
        vec3 n=normalize(ray);
        int a=int(phase);
        vec3 c=atmosphere(n,a);
        if(fract(phase)>0.)c=mix(c,atmosphere(n,a==3?0:a+1),fract(phase));
        gl_FragColor=vec4(c,1.);
      }`
  }))
  const ambient=new T.HemisphereLight(weather===1?0xffe2d3:0xe1ebff,0xcea688)
  scene.add(sky,ambient)
  const fog=colors.map(c=>new T.Color(c)),sunColors=[0xfff6e7,0xffcda3,0x839bff,0xc7d9ef].map(c=>new T.Color(c))
  return {sky,update(phase,lights){
    const a=Math.floor(phase),b=(a+1)%4,t=phase-a
    const mix=list=>T.MathUtils.lerp(list[a],list[b],t)
    sky.material.uniforms.phase.value=phase
    ambient.intensity=mix([1.47,1.36,.39,1.17])
    scene.environmentIntensity=mix([.74,1.04,.13,.38])
    scene.fog.color.lerpColors(fog[a],fog[b],t)
    scene.fog.density=mix([.0026,.003,.004,.006])*(street?.58:1)
    for(const light of lights){
      light.intensity=mix([2.24,2.76,.38,.96])
      light.color.lerpColors(sunColors[a],sunColors[b],t)
    }
  }}
}
export async function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const assets=await loadAssets(renderer)
  const camera=new T.PerspectiveCamera(55,1,.08,1150),rear=new T.PerspectiveCamera(31,4,.1,220)
  const post=postProcess(renderer,camera),cab=cockpit(camera)
  const probe=new T.CubeCamera(.3,220,new T.WebGLCubeRenderTarget(96,{type:T.HalfFloatType}))
  let reflected,studio,city,scene,csm,lightRig,cars=[],line,effects,lamp,showroom,high=true,lastProbe=-Infinity,ghost
  async function prepareCity(){assets.driver??=await assets.loadDriver()}
  function resize(){post.resize(high);csm?.updateFrustums()}
  window.addEventListener('resize',resize,{capture:true})
  function clearGhost() {
    if(ghost){ghost.tint.dispose();ghost.dispose();ghost=null}
  }
  function updateGhost(p,pose) {
    if(!pose)return clearGhost()
    if(ghost && ghost.spec!==p.spec)clearGhost()
    const gap=Math.hypot(p.x-pose.x,p.z-pose.z)
    if(gap<=1.8 || gap>=180){
      if(ghost)ghost.root.visible=false
      return
    }
    if(!ghost){
      ghost=createCar(assets,p.spec)
      ghost.spec=p.spec
      ghost.tint=new T.MeshBasicMaterial({color:0x65efff,transparent:true,depthWrite:false})
      ghost.root.traverse(o=>{
        if(!o.isMesh)return
        if(o.material.map===assets.shadow)o.material.visible=false
        else o.material=ghost.tint
        o.castShadow=false
      })
      scene.add(ghost.root)
    }
    ghost.root.visible=true
    ghost.tint.opacity=.19*T.MathUtils.smoothstep(gap,1.8,6)
    ghost.pose(pose)
  }
  function reset() {
    city?.dispose();city=null
    clearGhost()
    camera.removeFromParent()
    cab.dash.visible=false
    cars.forEach(model=>model.dispose());cars=[]
    if(csm){csm.dispose();csm=null}
    if(scene)disposeScene(scene,assets)
    scene=new T.Scene()
    scene.add(camera)
    lastProbe=-Infinity;reflected=null
    resize()
  }
  function garage(spec,angle) {
    if(!showroom) {
      reset();showroom=true
      scene.background=new T.Color(0x080e18)
      if(!studio){
        const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer)
        studio=pmrem.fromScene(room,.015)
        pmrem.dispose();room.dispose()
      }
      scene.environment=studio.texture;scene.environmentIntensity=1.08
      const floor=new T.Mesh(new T.CircleGeometry(31,96),new T.MeshStandardMaterial({color:0x242733,metalness:.51,roughness:.49}))
      floor.rotation.x=-Math.PI/2
      scene.add(floor,new T.HemisphereLight(0xe4eeff,0x6780a0,.87))
      for(const [x,z,color] of [[-4,-2,0xffffff],[2,4,0x86cfff],[0,2,0xffd1ad]]) {
        const light=new T.PointLight(color,38,16)
        light.position.set(x,4,z);scene.add(light)
      }
      for(const r of [3,3.09,8]) {
        const ring=new T.Mesh(new T.RingGeometry(r,r+.018,128),new T.MeshBasicMaterial({color:r===3?0xe32434:0x727f94}))
        ring.rotation.x=-Math.PI/2;ring.position.y=.006;scene.add(ring)
      }
      scene.fog=new T.FogExp2(0x091221,.067)
    }
    if(spec){
      cars[0]?.dispose()
      cars=[createCar(assets,spec)]
      scene.add(cars[0].root)
    }
    const d=innerWidth>820?Math.max(8.6,15.5/camera.aspect):Math.max(10,8.85/camera.aspect)
    camera.fov=34
    camera.position.set(Math.sin(angle)*d,2.04,Math.cos(angle)*d)
    camera.lookAt(0,.72,0)
    camera.setViewOffset(innerWidth,innerHeight,innerWidth>820?innerWidth*.17:0,innerWidth>820?0:innerHeight*.24,innerWidth,innerHeight)
    post.draw(scene,0,d)
  }
  function setGrid(race,quality) {
    high=quality;showroom=false
    camera.clearViewOffset()
    reset()
    const {weather,circuit}=race
    lightRig=lighting(scene,assets,weather,!circuit)
    if(circuit){
      createScenery(scene,circuit,weather,assets.normal)
      line=racingLine(circuit);scene.add(line.mesh)
      cars=race.cars.map(car=>createCar(assets,car.spec))
      scene.add(...cars.map(c=>c.root))
    } else {
      city=cityScene(scene,race,assets)
    }
    effects=particles(scene)
    csm=new CSM({camera,parent:scene,cascades:high?3:2,maxFar:165,shadowMapSize:high?1024:512,
      lightDirection:new T.Vector3(...(weather===1?[-1,-.46,-.18]:[.48,-.88,-.34])).normalize(),
      shadowBias:-.000093,lightMargin:90})
    for(const sun of csm.lights)sun.shadow.normalBias=.023
    lightRig.update(weather,csm.lights)
    scene.traverse(shadowMaterial)
    lamp=new T.SpotLight(0xe9f5ff,weather===2?570:270,90,.54,.62,1.63)
    scene.add(lamp,lamp.target)
  }
  function shadowMaterial(obj) {
    const mat=obj.material
    if(Array.isArray(mat)){for(const material of mat)shadowMaterial({material});return}
    if((mat?.isMeshStandardMaterial||mat?.isMeshLambertMaterial) && !csm.shaders.has(mat)) {
      const finish=mat.onBeforeCompile
      csm.setupMaterial(mat)
      if(finish!==T.Material.prototype.onBeforeCompile){
        const shadows=mat.onBeforeCompile
        mat.onBeforeCompile=shader=>{shadows(shader);finish(shader)}
      }
    }
  }
  function render(race,mode,settings,replaying=false,preview=false) {
    const {circuit,player:p}=race,q=city?{y:0,slope:0}:circuit.track(p.distance)
    const dx=Math.cos(p.yaw),dz=Math.sin(p.yaw),walking=city&&!race.active
    if(!walking){q.y=p.y-.51;q.slope=p.pitch}
    const model=city?city.update(shadowMaterial):cars[0]
    updateGhost(p,!replaying&&settings.ghost&&race.ghostPose)
    if(!city)for(const car of race.cars) {
      const model=cars[car.id],dist=Math.hypot(p.x-car.x,p.z-car.z)
      model.root.visible=!car.retired && dist<215
      if(model.root.visible)model.pose(car)
    }
    if(!city){line.mesh.visible=!!settings.hint&&!replaying;if(line.mesh.visible)line.update(race)}
    const rain=effects(race,q,walking)
    if(city&&settings.cycle)lightRig.update(race.phase,csm.lights)
    lamp.visible=!walking&&(race.covered||race.weather!==0||circuit?.id===1||city&&settings.cycle)
    if(city&&settings.cycle)lamp.intensity=270+300*Math.max(0,1-Math.abs(race.phase-2))
    lamp.position.set(p.x+dx*2,q.y+1.04,p.z+dz*2)
    const beam=city?q:circuit.track(p.distance+25)
    lamp.target.position.set(p.x+dx*24,beam.y-.14,p.z+dz*24)
    const shake=race.impact*Math.sin(race.elapsed*85)*.088+p.speed*.00012*Math.sin(race.elapsed*37)
    const interior=mode===3&&!walking
    let focus=0
    if(preview){
      const a=race.heading,portrait=preview==='portrait'
      const z=p.z+(portrait?0:1.4),d=portrait?1.72:Math.max(6.18,10.29/camera.aspect)
      focus=d
      camera.position.set(p.x-Math.cos(a)*d,portrait?1.55:1.12,z-Math.sin(a)*d)
      camera.lookAt(p.x,portrait?1.404:.87,z);camera.fov=portrait?Math.max(31,25/camera.aspect):31
    }else if(walking){
      const a=race.heading,back=race.cameraDistance(a,mode===1?5.4:3.18)
      camera.position.set(p.x-Math.cos(a)*back,p.y+.42+back*.174,p.z-Math.sin(a)*back)
      camera.rotation.set(-.157,-Math.PI/2-a,0,'YXZ');camera.fov=camera.aspect<1?63:56
    }else if(mode<4) {
      const [offset,up,tilt]=[[6.5,2.12,.108],[9,4,.181],[-1.42,1.19,.069],[.05,1.117,.025]][mode]
      const kick=p.shifting?Math.sin(Math.PI*p.shifting/p.spec.shift):0
      const a=p.yaw+(city&&mode<2?race.look:0)-(mode<2?.42:0)*(p.drift??0)
      const back=city&&mode<2?race.cameraDistance(a,offset):offset
      camera.position.set(p.x-Math.cos(a)*back,q.y+(race.covered?Math.min(3.38,up):up)-q.slope*back+shake,p.z-Math.sin(a)*back)
      camera.rotation.set(q.slope-tilt+(p.ax??0)*.0014-.012*kick,-Math.PI/2-a,shake*.18+p.roll*(interior?1:.18)-(p.ay??0)*.0015,'YXZ')
      camera.fov=(interior?68:52)+Math.min(1,p.speed/73)*11+Math.max(0,1.38-camera.aspect)*34-.65*kick
    } else if(mode===4) {
      const d=Math.floor(p.distance/65)*65+54,point=circuit.track(d,9.1)
      camera.position.set(point.x,point.y+3.7,point.z)
      camera.lookAt(p.x,q.y+.65,p.z);camera.fov=clampFov(camera.position.distanceTo(cars[0].root.position))
    } else {
      camera.position.set(p.x-9*dx+6*dz,q.y+10,p.z-9*dz-6*dx)
      camera.lookAt(p.x+dx*5,q.y,p.z+dz*5);camera.fov=53
    }
    lightRig.sky.position.copy(camera.position)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    csm.updateFrustums();csm.update()
    cab.dash.visible=false
    if(model)model.root.visible=false
    renderer.shadowMap.autoUpdate=false
    if(reflected&&model!==reflected){
      reflected.paint.envMap=reflected.glass.envMap=null
      reflected=null
    }
    if(model&&high && (Math.abs(p.distance-lastProbe)>65||model!==reflected)) {
      reflected=model
      probe.position.set(p.x,q.y+1.4,p.z)
      probe.update(renderer,scene)
      model.paint.envMap=probe.renderTarget.texture
      model.glass.envMap=probe.renderTarget.texture
      model.glass.envMapIntensity=1.35
      model.paint.envMapIntensity=1.45
      lastProbe=p.distance
    }
    const mirror=interior || !!settings.mirror && !replaying && !walking
    if(mirror) {
      rear.position.set(p.x-dx*2,q.y+1.52,p.z-dz*2)
      rear.rotation.set(-q.slope-.043,Math.PI/2-p.yaw,0,'YXZ')
      renderer.setRenderTarget(post.mirror);renderer.render(scene,rear)
    }
    renderer.shadowMap.autoUpdate=true
    if(model)model.root.visible=mode<2 || mode>=4
    cab.dash.visible=interior
    if(interior)cab.update(p)
    post.draw(scene,p.speed,mode===4?camera.position.distanceTo(cars[0].root.position):focus,mirror,
      interior?rain:0,race.elapsed,settings.wipers)
  }
  return {setGrid,render,garage,prepareCity}
}
const clampFov=distance=>Math.max(18,Math.min(66,650/distance))
