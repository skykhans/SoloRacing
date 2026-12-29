import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3, Quaternion, Euler } from 'three'
import { clamp, halfWidth } from './track.js'

export const initPhysics=()=>RAPIER.init()
export const dt=1/120
export const rotation=(yaw,pitch=0)=>new Quaternion().setFromEuler(new Euler(0,-yaw,pitch,'YXZ'))
const height=.51
const frontWeight=[.48,.59,.51,.41]
export function createWorld(circuit) {
  const world=new RAPIER.World({x:0,y:-9.81,z:0})
  world.timestep=dt
  const cross=[[-10.34,1.6],[-10.34,0],[-8.38,.075],[-7.49,0],[7.49,0],[8.38,.075],[10.34,0],[10.34,1.6]]
  const vertices=[],triangles=[],width=cross.length
  circuit.samples.forEach((p,i)=>{
    cross.forEach(([offset,rise],j)=>{
      vertices.push(p.x-p.dz*offset,p.y+rise,p.z+p.dx*offset)
      if(!j)return
      const a=i*width+j,b=((i+1)%circuit.samples.length)*width+j
      triangles.push(a-1,a,b,b,b-1,a-1)
    })
  })
  world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(triangles)).setFriction(.32).setRestitution(.17))
  world.step()
  return world
}
export function attachCar(world,car) {
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(car.x,car.y,car.z)
    .setRotation(rotation(car.yaw,car.pitch)).setCanSleep(false).setCcdEnabled(true).setAngularDamping(.42))
  const front=frontWeight[car.spec.id],center=(front-.5)*2.76
  world.createCollider(RAPIER.ColliderDesc.roundCuboid(1.96,.21,.78,.18).setMassProperties(car.spec.kg*.93,
    {x:center/.93,y:-.04,z:0},{x:car.spec.kg*.43,y:car.spec.kg*1.58,z:car.spec.kg*1.45},rotation(0)).setFriction(.37).setRestitution(.17),body)
  world.createCollider(RAPIER.ColliderDesc.roundCuboid(.72,.12,.55,.2).setTranslation(0,.48,0).setMass(car.spec.kg*.07),body)
  return body
}
export function vehicleState(vehicle,x,z,yaw,road={y:0,slope:0}) {
  return {spec:vehicle,x,y:road.y+height,z,yaw,pitch:Math.asin(road.slope),roll:0,grounded:4,damage:0,hitX:0,hitZ:0,lane:0,distance:0,angle:0,speed:0,gear:1,rpm:980,shifting:0,steer:0,slip:0,heat:0,ax:0,ay:0,wheels:wheels(),brake:false}
}
export function syncCar(body,car) {
  const pos=body.translation(),v=body.linvel(),e=new Euler().setFromQuaternion(new Quaternion().copy(body.rotation()),'YXZ')
  Object.assign(car,{x:pos.x,y:pos.y,z:pos.z,yaw:-e.y,pitch:e.z,roll:e.x,speed:Math.hypot(v.x,v.z)})
}
export function impact(body,car,before) {
  const v=body.linvel(),x=before.x-v.x,z=before.z-v.z,hit=Math.hypot(x,z)
  if(hit>1.6){
    car.damage=clamp(car.damage+(hit-1.6)/65,0,1)
    car.hitX=(x*Math.cos(car.yaw)+z*Math.sin(car.yaw))/hit
    car.hitZ=(z*Math.cos(car.yaw)-x*Math.sin(car.yaw))/hit
  }
  return hit
}
export function torque(spec,rpm) {
  const curve=spec.tune
  const i=Math.max(1,curve.findIndex(([r])=>r>=Math.min(spec.redline,rpm)))
  const [r0,t0]=curve[i-1],[r1,t1]=curve[i]
  return (t0+(t1-t0)*clamp((rpm-r0)/(r1-r0),0,1))*(1+.072*spec.build.levels[0])
}
export const wheels=()=>Array.from({length:4},()=>({compression:0,rate:0,spin:0,slip:0}))
const gearRatios=[3.36,2.28,1.72,1.37,1.13,.95]
const radius=.365
function gearing(car,speed,input,manual) {
  const spec=car.spec
  const finalDrive=spec.redline*radius*Math.PI/30/(spec.top/3.6)/gearRatios[5]
  let gear=car.gear
  const ratio=g=>(g===-1?-3.8:gearRatios[g-1])*finalDrive
  const rpm=g=>Math.max(980,speed*ratio(g)*30/(radius*Math.PI))
  car.shifting=Math.max(0,car.shifting-dt)
  if(!car.shifting) {
    if(input.reverse && Math.abs(speed)<2.8)gear=-1
    if(!input.reverse && input.gas && gear===-1 && speed> -1.6)gear=1
    if(gear>0) {
      if(manual) {
        if(input.shift>0 && gear<6)gear++
        if(input.shift<0 && gear>1 && rpm(gear-1)<spec.redline)gear--
      } else if(gear<6 && rpm(gear)>spec.redline*.94)gear++
      else if(gear>1 && rpm(gear)<spec.redline*.53)gear--
    }
    if(gear!==car.gear)car.shifting=gear<0?.09:spec.shift
  }
  car.gear=gear
  const throttle=gear===-1?input.reverse:input.gas
  const rev=Math.max(rpm(gear),gear===1 && throttle && !manual?spec.redline*.27:0)
  car.rpm=clamp(rev+(throttle?car.slip*1240:0),980,spec.redline)
  car.throttle=throttle && !car.shifting && !input.brake && rev<spec.redline && !(gear===-1 && speed< -16) ? Number(throttle) : 0
  return car.throttle*torque(spec,car.rpm)*ratio(gear)*.91/radius
}

// Pure pursuit supplies a steer angle, never a change of position or heading.
export function pursuit(car,circuit,offset=0) {
  const ahead=clamp(5+car.speed*.34,7,27)
  const target=circuit.track(car.distance+ahead,offset)
  const dx=target.x-car.x,dz=target.z-car.z
  return Math.atan2(5.5*(dz*Math.cos(car.yaw)-dx*Math.sin(car.yaw)),dx*dx+dz*dz)
}

// Measure each spring along the chassis normal. Only a tyre in contact can generate force.
function suspension(world,body,car) {
  const q=body.rotation(),up=new Vector3(0,1,0).applyQuaternion(q),down=up.clone().negate()
  const origin=body.translation(),{kg,spring,id}=car.spec,front=frontWeight[id]
  car.grounded=0
  const impulses=[]
  for(const [i,w] of car.wheels.entries()){
    const hub=new Vector3(i<2?1.38:-1.38,0,i%2?.892:-.892).applyQuaternion(q).add(origin)
    const ray=new RAPIER.Ray(hub,down)
    const hit=world.castRayAndGetNormal(ray,height+.155,true,RAPIER.QueryFilterFlags.ONLY_FIXED)
    w.load=0;w.contact=null;w.slip=0
    if(!hit || up.dot(hit.normal)<.48){w.compression=-.155;continue}
    w.contact=ray.pointAt(hit.timeOfImpact)
    const normal=new Vector3().copy(hit.normal)
    w.compression=clamp(height-hit.timeOfImpact,-.155,.16)
    w.rate=-normal.dot(body.velocityAtPoint(hub))
    const preload=kg*9.81*(i<2?front:1-front)*.5
    w.load=clamp(preload+w.compression*spring*48500+w.rate*5100*Math.sqrt(spring),0,kg*19)
    impulses.push([normal.multiplyScalar(w.load*dt),w.contact])
    car.grounded++
  }
  for(const [force,point] of impulses)body.applyImpulseAtPoint(force,point,true)
  return up
}
export function drive(body,car,race,input) {
  const {spec}=car,{circuit,aids}=race
  const a=car.yaw,c=Math.cos(a),s=Math.sin(a),v=body.linvel(),yaw=-body.angvel().y
  const u=v.x*c+v.z*s,lateral=v.z*c-v.x*s
  car.drift=Math.atan2(-lateral,Math.max(5,Math.abs(u)))
  const up=suspension(race.world,body,car)
  const driveForce=gearing(car,u,input,aids.manual)*(1-car.damage*.38)
  const reversing=input.reverse || u< -1
  const steerLimit=.52/(1+Math.abs(u)*.099)
  const assist=car.grounded && circuit && aids.steering && !reversing && !input.slide && Math.abs(car.angle)<1.1
  const base=assist?pursuit(car,circuit,clamp(car.lane*.32,-2.8,2.8))*1.34:0
  const requested=clamp(base+input.turn*steerLimit,-.57,.57)
  car.steer+=(requested-car.steer)*dt*14
  const brake=input.brake || (input.reverse && u>.1) || (input.gas && u< -1)
  car.brake=!!(brake||input.slide)
  car.abs=car.tcs=car.esc=false

  const orientation=body.rotation(),weight=spec.kg*9.81
  let forceX=0,forceY=0,maxSlip=0
  for(let i=0;i<4;i++) {
    const front=i<2,wheel=car.wheels[i],{load,contact}=wheel
    if(!contact)continue
    const x=front?1.38:-1.38,y=i%2?.892:-.892
    const lane=car.lane+y*Math.cos(car.angle)+x*Math.sin(car.angle)
    const edge=circuit?Math.abs(lane):0
    const kerb=edge>7.49 && edge<8.38
    const friction=spec.grip*race.grip*(edge>halfWidth+.88?.53:kerb?.81:1)
    const traction=load*friction
    const angle=front?car.steer:0,cs=Math.cos(angle),sn=Math.sin(angle)
    const along=(u-yaw*y)*cs+(lateral+yaw*x)*sn
    const across=(lateral+yaw*x)*cs-(u-yaw*y)*sn
    const slipAngle=Math.atan2(across,Math.max(4,Math.abs(along)))
    const hand=input.slide && !front
    const reserve=clamp(1-Math.abs(slipAngle)*4,.35,reversing?.99:.92)
    const drive=driveForce*(front?spec.bias:1-spec.bias)*.5
    let longitudinal=drive
    if(Math.abs(drive)>traction*reserve && aids.tcs) {
      longitudinal=Math.sign(drive)*traction*reserve
      car.tcs=true
    }
    if(brake || hand) {
      const demand=hand?weight*.7:weight*(front?.5:.34)*brake
      const regulate=aids.abs && !hand && demand>traction*reserve && Math.abs(along)>1
      car.abs ||= regulate
      longitudinal=-Math.sign(along)*Math.min(Math.abs(along)*spec.kg*6,regulate?traction*reserve:demand)
    }
    const locked=(hand||brake&&!aids.abs) && Math.abs(longitudinal)>traction*.99
    const slip=clamp((Math.abs(longitudinal)-traction)/Math.max(1,traction),0,1)
    const fx=clamp(longitudinal,-traction,traction)*(locked?.73:1)
    const available=Math.sqrt(Math.max(0,traction*traction-fx*fx))
    const fy=-Math.tanh(slipAngle*14)*available*(locked?.15:1-.34*clamp(Math.abs(slipAngle)-.18,0,1))
    const localX=fx*cs-fy*sn,localY=fy*cs+fx*sn

    forceX+=localX;forceY+=localY
    const impulse=new Vector3(localX*dt,0,localY*dt).applyQuaternion(orientation)
    body.applyImpulseAtPoint(impulse,contact,true)
    wheel.spin+=(locked?0:along+Math.sign(drive)*slip*12)*dt/radius
    wheel.slip=Math.max(slip,Math.abs(slipAngle)*Math.min(2,car.speed*.1))
    maxSlip=Math.max(wheel.slip,maxSlip)
  }

  if(aids.esc && !input.slide && car.grounded>=2) {
    const desired=clamp(u*Math.tan(car.steer)/2.76,-14/Math.max(6,car.speed),14/Math.max(6,car.speed))
    const correction=clamp((desired-yaw)*4+lateral*Math.sign(u)*.35,-4,4)

    body.applyTorqueImpulse({x:0,y:-correction*spec.kg*1.6*dt,z:0},true)
    car.esc=Math.abs(correction)>1
  }
  car.slip=maxSlip
  car.heat=clamp(car.heat+dt*((car.brake?car.speed*.044:0)-.24),0,1)
  const off=circuit && Math.abs(car.lane)>8.4

  const drag=-u*Math.abs(u)*(.4+spec.build.wing*.034)-(car.grounded?clamp(u*6,-1,1)*spec.kg*(off?4:.21):0)
  const force=up.multiplyScalar(car.grounded?-u*u*(.25+spec.build.wing*.105):0)
  force.x+=drag*c;force.z+=drag*s
  body.applyImpulse(force.multiplyScalar(dt),true)
  car.ax+=((forceX+drag)/spec.kg-car.ax)*.09
  car.ay+=(forceY/spec.kg-car.ay)*.09
}
export function driveOpponent(body,ai,race,fx,fz,yaw){
  suspension(race.world,body,ai)
  if(!ai.grounded)return
  body.applyImpulse({x:fx*dt*ai.spec.kg,y:0,z:fz*dt*ai.spec.kg},true)
  body.setAngvel({...body.angvel(),y:-yaw},true)
}
