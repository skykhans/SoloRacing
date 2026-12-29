import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { clamp } from './track.js'

export const wiperPhase=t=>t/1.8%1

export function postProcess(renderer,camera) {
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),samples:2})
  const mirror=new T.WebGLRenderTarget(512,128)
  const u={image:{value:target.texture},depthTex:{value:target.depthTexture},rear:{value:mirror.texture},
    glass:{value:new T.Vector4()},pixel:{value:new T.Vector2()},motion:{value:0},focus:{value:0},showMirror:{value:false},detailed:{value:true}}
  const quad=new FullScreenQuad(new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 vUv;
      uniform sampler2D image,depthTex,rear;
      uniform vec2 pixel;
      uniform vec4 glass;
      uniform float motion,focus;
      uniform bool showMirror,detailed;
      float distanceAt(vec2 uv){return .08 / (1.00006957-texture2D(depthTex,uv).x);}
      vec3 windshield(vec3 color){
        vec2 scale=vec2(pixel.y/pixel.x,1.)*glass.z;
        vec2 p=(vUv-.5)*scale;
        if(abs(p.x)>.85-.29*p.y || p.y<-.29 || p.y>.56 || distanceAt(vUv)<1.45)return color;
        vec2 arm=p+vec2(0.,.3);
        float r=length(arm),wet=glass.x;
        if(glass.w>=0. && r<.79){
          float a=atan(arm.y,-arm.x);
          float blade=.07+1.5*(1.-cos(6.283185*glass.w));
          float edge=abs(sin(a-blade))*r;
          float width=r<.22?.005:.009;
          if(abs(a-blade)<1.57 && edge<width+.002){
            vec3 rubber=vec3(.006+.047*smoothstep(width-.004,width,edge));
            return mix(rubber,color,smoothstep(width,width+.002,edge));
          }
          // Invert the cosine stroke to find the last pass over this point.
          if(r>.22 && a>.07 && a<3.07){
            float pass=acos(1.-(a-.07)/1.5)/6.283185;
            float age=min(fract(glass.w-pass),fract(glass.w+pass));
            wet*=smoothstep(.02,.62,age);
          }
        }
        vec2 grid=p*32.;
        grid.x+=sin(grid.y*.48)*.62;
        grid.y+=cos(grid.x*.41)*.53;
        vec3 seed=fract(vec3(floor(grid).xyx)*vec3(.1031,.103,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
        float age=fract(rnd.z+glass.y*(.29+.24*rnd.x));
        float size=(.065+.19*rnd.y*rnd.y)*smoothstep(0.,.15,age)*(1.-smoothstep(.52,.86,age));
        vec2 uv=fract(grid)-.5-(rnd.xy-.5)*vec2(.47,.29);
        uv.y=uv.y*.84+.19*(age*age-.4);
        float d=length(uv);
        if(d>=size)return color;
        vec2 normal=uv/size;
        vec3 lens=texture2D(image,vUv+normal*.015/scale).rgb;
        float glint=1.-smoothstep(.09,.44,length(normal-vec2(-.31,.43)));
        lens=lens*(.94-.32*normal.y)+vec3(.72,.84,1.)*(.05+.64*glint);
        return mix(color,lens,wet*smoothstep(0.,.055,size-d));
      }
      void main(){
        vec2 center=vUv-vec2(.5,.57);
        vec3 color=texture2D(image,vUv).rgb;
        if(detailed){
          float d=distanceAt(vUv);
          float ao=0.;vec3 sum=vec3(0.),glow=vec3(0.);
          float defocus=focus>0.?smoothstep(.20,.95,abs(1.-focus/d))*3.5:0.;
          vec2 blur=center*motion*smoothstep(.16,.59,length(center));
          for(int j=0;j<8;j++) {
            float f=float(j)/8.;vec2 dir=vec2(cos(6.283*f),sin(6.283*f));
            float delta=(d-distanceAt(vUv+dir*pixel*5.))/max(.5,d);
            ao+=smoothstep(.006,.05,delta)*(1.-smoothstep(.07,.23,delta));
            sum+=texture2D(image,vUv-blur*f+dir*defocus*pixel).rgb;
            glow+=max(texture2D(image,vUv+dir*pixel*3.).rgb-1.,0.);
          }
          color=((color+sum)/9.)*(1.-ao*.052)+glow*.032;
        }
        if(glass.x>.02)color=windshield(color);
        color*=1.035-dot(center,center)*.28;
        if(showMirror){
          vec2 uv=vec2((.5-vUv.x)*3.85+.5,(vUv.y-.87)*9.5);
          float edge=max(abs(uv.x-.5),abs(uv.y-.5));
          if(edge<.54)color=edge<.5?texture2D(rear,uv).rgb:vec3(.009);
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  renderer.toneMapping=T.NeutralToneMapping
  renderer.toneMappingExposure=1.12
  function resize(high) {
    const scale=Math.min(devicePixelRatio,Math.sqrt((high?2200000:930000)/(innerWidth*innerHeight)))
    const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
    renderer.setSize(w,h,false)
    target.setSize(w,h)
    u.pixel.value.set(1/w,1/h)
    u.detailed.value=high
    camera.aspect=w/h
    camera.updateProjectionMatrix()
  }
  function draw(scene,speed=0,focus=0,showMirror=false,rain=0,time=0,wipers=false) {
    u.glass.value.set(rain,time,2/camera.projectionMatrix.elements[5],wipers?wiperPhase(time):-1)
    u.showMirror.value=showMirror
    u.motion.value=clamp((speed-27)/52,0,1)*.064
    u.focus.value=focus
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }
  return {resize,draw,mirror}
}

export function racingLine(circuit) {
  const n=55,geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(n*9),3),color=new T.BufferAttribute(new Float32Array(n*9),3)
  geometry.setAttribute('position',pos);geometry.setAttribute('color',color)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,opacity:.83,depthWrite:false}))
  mesh.frustumCulled=false
  function update(race) {
    const p=race.player
    for(let i=0;i<n;i++) {
      const d=Math.floor(p.distance/4)*4+4*(i+2),lane=circuit.line(d)
      const speed=circuit.targetSpeed(d,10.4*race.grip)
      const projected=Math.sqrt(p.speed**2+Math.min(25,d-p.distance)*6)
      const rgb=projected>speed+1?[2,.008,.012]:projected>speed-5?[1.6,.73,0]:[.02,1,.41]
      for(let j=0;j<3;j++) {
        const q=circuit.track(j===1?d+1.68:d,lane+(j-1)*.47)
        pos.setXYZ(i*3+j,q.x,q.y+.082,q.z)
        color.setXYZ(i*3+j,...rgb)
      }
    }
    pos.needsUpdate=color.needsUpdate=true
  }
  return {mesh,update}
}

function tyreMarks(scene) {
  const capacity=1600,points=new T.BufferAttribute(new Float32Array(capacity*18),3).setUsage(T.DynamicDrawUsage)
  const geo=new T.BufferGeometry().setAttribute('position',points)
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x080a0d,side:T.DoubleSide,transparent:true,depthWrite:false}))
  mesh.frustumCulled=false;scene.add(mesh)
  const prev=[]
  let cursor=0,owner
  return (car,delta,wet)=>{
    mesh.material.opacity=wet?.32:.6
    if(delta<0)cursor=0
    if(car!==owner || delta<0 || delta>.3)prev.length=0
    owner=car
    if(car && delta>0)car.wheels.forEach((w,i)=>{
      if(!car.grounded || car.speed<3 || w.compression<=-.154 || !(w.slip>.19 || car.brake && car.speed>15 || wet && car.speed>20)){
        prev[i]=null;return
      }
      const side=i%2?.892:-.892,along=i<2?1.38:-1.38
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
      const p=w.contact??{x:car.x+c*along-s*side,y:car.y-.51+w.compression+along*Math.sin(car.pitch)-side*Math.sin(car.roll),z:car.z+s*along+c*side}
      const a=[p.x+s*.122,p.y+.033,p.z-c*.122],b=[p.x-s*.122,p.y+.033,p.z+c*.122]
      const old=prev[i]
      if(old){
        const d=Math.hypot(old.x-p.x,old.z-p.z)
        if(d<.13)return
        if(d<12){
          const offset=cursor++%capacity*18
          points.array.set([...old.a,...old.b,...a,...a,...old.b,...b],offset)
          points.addUpdateRange(offset,18);points.needsUpdate=true
        }
      }
      prev[i]={a,b,x:p.x,z:p.z}
    })
    geo.setDrawRange(0,Math.min(cursor,capacity)*6)
  }
}
export function particles(scene) {
  const marks=tyreMarks(scene)
  const drops=new Float32Array(950*6)
  for(let i=0;i<drops.length;i+=6) {
    const x=Math.random()*44-22,y=Math.random()*21,z=Math.random()*55-27.5
    drops.set([x,y,z,x+.025,y+.56,z+.065],i)
  }
  const rain=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(drops,3)),
    new T.LineBasicMaterial({color:0xc3daee,transparent:true,opacity:.4,depthWrite:false}))
  scene.add(rain)
  const sparks=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(Array.from({length:135},()=>Math.random()-.5),3)),
    new T.PointsMaterial({color:new T.Color(6,1.5,.12),size:.067}))
  scene.add(sparks)
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,0,32,32,32)
  gradient.addColorStop(0,'#ffffffec');gradient.addColorStop(1,'#fff0');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64)
  const smokeMap=new T.CanvasTexture(canvas)
  const smoke=Array.from({length:24},()=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:smokeMap,transparent:true,opacity:.33,depthWrite:false}))
    sprite.visible=false;scene.add(sprite);return sprite
  })
  let last=0,index=0
  return (race,q,walking)=>{
    const p=race.player,t=race.elapsed,delta=clamp(t-last,0,.1)
    const strength=race.covered?0:race.rain??Number(race.weather===3)
    const wet=strength>.02
    rain.visible=wet
    rain.material.opacity=.4*strength
    marks(walking?null:p,t-last,wet)
    if(wet){
      rain.position.set(p.x,q.y-5,p.z)
      const attr=rain.geometry.attributes.position
      for(let i=0;i<drops.length;i+=6){drops[i+1]=(drops[i+1]+21-delta*23)%21;drops[i+4]=drops[i+1]+.56}
      attr.needsUpdate=true
    }
    sparks.visible=!walking&&race.impact>.06
    if(sparks.visible) {
      const x=p.hitX*1.9,z=p.hitZ
      sparks.position.set(p.x+x*Math.cos(p.yaw)-z*Math.sin(p.yaw),q.y+.46,p.z+x*Math.sin(p.yaw)+z*Math.cos(p.yaw))
      sparks.scale.setScalar(3.2-2*race.impact)
      sparks.rotation.y=t*5
    }
    if(!walking && p.grounded && p.speed>5 && (p.slip>.37 || wet) && t>last) {
      const s=index%2?1:-1,sprite=smoke[index++%smoke.length]
      sprite.visible=true;sprite.userData.time=t
      sprite.position.set(p.x-1.6*Math.cos(p.yaw)-s*Math.sin(p.yaw),q.y+.25,p.z-1.6*Math.sin(p.yaw)+s*Math.cos(p.yaw))
    }
    for(const sprite of smoke)if(sprite.visible){
      const age=t-sprite.userData.time
      sprite.visible=age>=0&&age<.65
      sprite.position.y+=delta*1.2
      sprite.scale.setScalar(.55+age*3.8)
      sprite.material.opacity=(.65-age)*(wet?.32:.78)
    }
    last=t
    return strength
  }
}
