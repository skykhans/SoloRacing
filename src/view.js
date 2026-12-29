import * as T from 'three'
import { CSM } from 'three/addons/csm/CSM.js'
import { loadAssets,createCar } from './car.js'
import { createScenery } from './scenery.js'
import { postProcess,racingLine,particles } from './effects.js'

function cockpit(camera) {
  const dash=new T.Group(),wheel=new T.Group()
  const black=new T.MeshBasicMaterial({color:0x101218}),gray=new T.MeshBasicMaterial({color:0x353944})
  function box(parent,mat,x,y,z,w,h,l) {
    const m=new T.Mesh(new T.BoxGeometry(w,h,l),mat)
    m.position.set(x,y,z);parent.add(m);return m
  }
  box(dash,black,0,-.66,-1.24,4,.72,.36)
  box(dash,gray,0,-.47,-1.037,3,.018,.04)
  for(const s of [-1,1])box(dash,black,s*.85,.03,-1,.084,1.83,.15).rotation.z=s*.29
  box(dash,black,0,.67,-1,3,.23,.21)
  const display=document.createElement('canvas');display.width=512;display.height=160
  const map=new T.CanvasTexture(display),ctx=display.getContext('2d')
  map.colorSpace=T.SRGBColorSpace
  const panel=new T.Mesh(new T.PlaneGeometry(.412,.13),new T.MeshBasicMaterial({map}))
  panel.position.set(0,-.344,-.991);dash.add(panel)
  box(dash,black,0,-.359,-1.016,.46,.212,.045)
  wheel.position.set(0,-.402,-.653)
  wheel.add(new T.Mesh(new T.TorusGeometry(.23,.024,12,64),black))
  box(wheel,gray,0,0,0,.43,.044,.027)
  box(wheel,black,0,0,0,.151,.117,.06)
  box(wheel,new T.MeshBasicMaterial({color:0xf2283c}),0,.229,0,.016,.052,.052)
  dash.add(wheel);camera.add(dash)
  return {dash,update(p){
    wheel.rotation.z=-p.steer*4
    ctx.fillStyle='#161921';ctx.fillRect(0,0,512,160)
    ctx.fillStyle='#5cf1a6';ctx.fillRect(12,7,488*p.rpm/p.spec.redline,12)
    ctx.fillStyle='white';ctx.font='bold 84px Arial';ctx.textAlign='center'
    ctx.fillText(Math.round(p.speed*3.6),246,108)
    ctx.font='bold 25px Arial';ctx.fillText('KM/H',246,143);ctx.fillText(Math.round(p.rpm)+' RPM',405,78)
    ctx.font='bold 64px Arial';ctx.fillStyle='#ff4450';ctx.fillText(p.gear<0?'R':Math.round(p.gear),66,96)
    map.needsUpdate=true
  }}
}
function disposeScene(scene,assets) {
  const materials=new Set(),geometry=new Set()
  scene.traverse(obj=>{
    if(obj.geometry)geometry.add(obj.geometry)
    if(obj.material)materials.add(obj.material)
    if(obj.isInstancedMesh)obj.dispose()
    obj.shadow?.dispose()
  })
  for(const g of geometry)g.dispose()
  for(const m of materials){if(m.map && m.map!==assets.sky)m.map.dispose();m.dispose()}
  scene.clear()
}
function lighting(scene,assets,weather) {
  const colors=[0xb5d4ec,0xe9a476,0x101728,0x899dae]
  scene.fog=new T.FogExp2(colors[weather],[.0026,.003,.004,.006][weather])
  scene.environment=assets.sky
  scene.environmentIntensity=[.65,.43,.13,.38][weather]
  const sky=new T.Mesh(new T.SphereGeometry(950,48,28),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{sky:{value:assets.sky},weather:{value:weather}},
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D sky;uniform int weather;varying vec3 ray;
      void main(){vec3 n=normalize(ray);
        vec2 uv=vec2(atan(n.z,n.x)*.159155+.5,asin(n.y)*.31831+.5);
        vec3 c=texture2D(sky,uv).rgb;
        float k=dot(c,vec3(.28,.62,.1));
        if(weather==1) {
          float d=length(n-normalize(vec3(1.,.14,.18)));
          c=mix(k*vec3(2.6,1.08,.54),c*vec3(1.,.39,.45),smoothstep(.04,.55,n.y));
          c+=vec3(1.2,.38,.07)*pow(max(0.,1.-d),5.)+vec3(5.,3.,.91)*(1.-smoothstep(.041,.043,d));
        }
        if(weather==2)c=c*vec3(.032,.049,.108)+vec3(.006,.008,.028);
        if(weather==3)c=vec3(.37,.46,.56)*(.2+k*.81);
        gl_FragColor=vec4(c,1.);
      }`
  }))
  scene.add(sky,new T.HemisphereLight(weather===1?0xffd2bd:0xe1ebff,0xcea688,[1.47,1.25,.39,1.17][weather]))
  return sky
}
export async function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const assets=await loadAssets(renderer)
  const camera=new T.PerspectiveCamera(55,1,.08,1150),rear=new T.PerspectiveCamera(31,4,.1,220)
  const post=postProcess(renderer,camera),cab=cockpit(camera)
  const probe=new T.CubeCamera(.3,220,new T.WebGLCubeRenderTarget(96,{type:T.HalfFloatType}))
  let scene,csm,sky,cars=[],line,effects,lamp,showroom,high=true,lastProbe=-Infinity
  function resize(){post.resize(high);csm?.updateFrustums()}
  window.addEventListener('resize',resize)
  function reset() {
    camera.removeFromParent()
    cab.dash.visible=false
    cars.forEach(model=>model.dispose());cars=[]
    if(csm){csm.dispose();csm=null}
    if(scene)disposeScene(scene,assets)
    scene=new T.Scene()
    scene.add(camera)
    lastProbe=-Infinity
    resize()
  }
  function garage(spec,angle) {
    if(!showroom) {
      reset();showroom=true
      scene.background=new T.Color(0x080e18)
      scene.environment=assets.sky;scene.environmentIntensity=.62
      const floor=new T.Mesh(new T.CircleGeometry(31,96),new T.MeshStandardMaterial({color:0x242733,metalness:.51,roughness:.49}))
      floor.rotation.x=-Math.PI/2
      scene.add(floor,new T.HemisphereLight(0xe4eeff,0x6780a0,1.47))
      for(const [x,z,color] of [[-4,-2,0xffffff],[2,4,0x86cfff],[0,2,0xffd1ad]]) {
        const light=new T.PointLight(color,77,16)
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
    const d=innerWidth>820?7.2:Math.max(7,6.25/camera.aspect)
    camera.fov=34
    camera.position.set(Math.sin(angle)*d,1.83,Math.cos(angle)*d)
    camera.lookAt(0,.72,0)
    camera.setViewOffset(innerWidth,innerHeight,innerWidth>820?-innerWidth*.14:0,innerWidth>820?0:-innerHeight*.17,innerWidth,innerHeight)
    post.draw(scene,0,d)
  }
  function setGrid(race,quality) {
    high=quality;showroom=false
    camera.clearViewOffset()
    reset()
    const {weather,circuit}=race
    sky=lighting(scene,assets,weather)
    createScenery(scene,circuit,weather,assets.normal)
    line=racingLine(circuit);scene.add(line.mesh)
    effects=particles(scene,weather===3,assets.shadow)
    cars=race.cars.map(car=>createCar(assets,car.spec))
    scene.add(...cars.map(c=>c.root))
    csm=new CSM({camera,parent:scene,cascades:high?3:2,maxFar:165,shadowMapSize:high?1024:512,
      lightDirection:new T.Vector3(...(weather===1?[-1,-.46,-.18]:[.48,-.88,-.34])).normalize(),
      lightIntensity:[2.24,2.76,.38,.96][weather],shadowBias:-.00023,lightMargin:90})
    for(const sun of csm.lights) {
      sun.shadow.normalBias=.048;sun.color.set([0xfff6e7,0xffbf8a,0x839bff,0xc7d9ef][weather])
    }
    scene.traverse(obj=>{
      const mat=obj.material
      if((mat?.isMeshStandardMaterial||mat?.isMeshLambertMaterial) && !csm.shaders.has(mat))csm.setupMaterial(mat)
    })
    lamp=new T.SpotLight(0xe9f5ff,weather===2?1000:410,90,.54,.62,1.63)
    lamp.visible=weather!==0||circuit.id===1
    scene.add(lamp,lamp.target)
  }
  function render(race,mode,settings,replaying=false) {
    const {circuit,player:p}=race,q=circuit.track(p.distance)
    const dx=Math.cos(p.yaw),dz=Math.sin(p.yaw)
    for(const car of race.cars) {
      const model=cars[car.id],dist=Math.hypot(p.x-car.x,p.z-car.z)
      model.root.visible=!car.retired && dist<215
      if(model.root.visible)model.pose(car,circuit.track(car.distance))
    }
    line.mesh.visible=!!settings.hint && !replaying
    if(line.mesh.visible)line.update(race)
    effects(race,q)
    lamp.position.set(p.x+dx*2,q.y+1.04,p.z+dz*2)
    const beam=circuit.track(p.distance+25)
    lamp.target.position.set(p.x+dx*24,beam.y-.14,p.z+dz*24)
    const shake=race.impact*Math.sin(race.elapsed*85)*.088+p.speed*.00012*Math.sin(race.elapsed*37)
    const interior=mode===3
    if(mode<4) {
      const [back,up,tilt]=[[6.88,2.59,.137],[9,4,.181],[-1.42,1.19,.069],[.05,1.117,.025]][mode]
      const a=p.yaw-(mode<2?.42:0)*p.angle
      camera.position.set(p.x-Math.cos(a)*back,q.y+up-q.slope*Math.cos(p.angle)*back+shake,p.z-Math.sin(a)*back)
      camera.rotation.set(q.slope*Math.cos(p.angle)-tilt,-Math.PI/2-a,shake*.18,'YXZ')
      camera.fov=(interior?68:52)+Math.min(1,p.speed/73)*9+Math.max(0,1.38-camera.aspect)*34
    } else if(mode===4) {
      const d=Math.floor(p.distance/65)*65+54,point=circuit.track(d,9.1)
      camera.position.set(point.x,point.y+3.7,point.z)
      camera.lookAt(p.x,q.y+.65,p.z);camera.fov=clampFov(camera.position.distanceTo(cars[0].root.position))
    } else {
      camera.position.set(p.x-9*dx+6*dz,q.y+10,p.z-9*dz-6*dx)
      camera.lookAt(p.x+dx*5,q.y,p.z+dz*5);camera.fov=53
    }
    sky.position.copy(camera.position)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    csm.updateFrustums();csm.update()
    cab.dash.visible=false
    cars[0].root.visible=false
    renderer.shadowMap.autoUpdate=false
    if(high && Math.abs(p.distance-lastProbe)>65) {
      probe.position.set(p.x,q.y+1.4,p.z)
      probe.update(renderer,scene)
      cars[0].paint.envMap=probe.renderTarget.texture
      cars[0].paint.envMapIntensity=.91
      lastProbe=p.distance
    }
    const mirror=interior || !!settings.mirror && !replaying
    if(mirror) {
      rear.position.set(p.x-dx*2,q.y+1.52,p.z-dz*2)
      rear.rotation.set(-q.slope-.043,Math.PI/2-p.yaw,0,'YXZ')
      renderer.setRenderTarget(post.mirror);renderer.render(scene,rear)
    }
    renderer.shadowMap.autoUpdate=true
    cars[0].root.visible=mode<2 || mode>=4
    cab.dash.visible=interior
    if(interior)cab.update(p)
    post.draw(scene,p.speed,mode===4?camera.position.distanceTo(cars[0].root.position):0,mirror)
  }
  return {setGrid,render,garage}
}
const clampFov=distance=>Math.max(18,Math.min(66,650/distance))
