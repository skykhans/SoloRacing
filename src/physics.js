import RAPIER from '@dimforge/rapier2d-compat'
import { clamp, halfWidth, wrap } from './track.js'

export const initPhysics=()=>RAPIER.init()
export const dt=1/120
export function createWorld(circuit) {
  const world=new RAPIER.World({x:0,y:0})
  world.timestep=dt
  for(const side of [-1,1]) {
    const points=[]
    for(const p of [...circuit.samples,circuit.samples[0]])points.push(p.x-p.dz*side*10.34,p.z+p.dx*side*10.34)
    world.createCollider(RAPIER.ColliderDesc.polyline(new Float32Array(points)).setFriction(.24).setRestitution(.24))
  }
  return world
}
export function attachCar(world,car,track) {
  const p=track(car.distance,car.lane)
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.z)
    .setRotation(Math.atan2(p.dz,p.dx)).setCanSleep(false).setCcdEnabled(true))
  world.createCollider(RAPIER.ColliderDesc.roundCuboid(1.98,.77,.2).setMass(car.spec.kg).setFriction(.19).setRestitution(.18),body)
  return body
}
export function torque(spec,rpm) {
  const t=clamp(rpm/spec.redline,0,1)*5,i=Math.min(4,Math.floor(t))
  const fraction=spec.tune[i]+(spec.tune[i+1]-spec.tune[i])*(t-i)
  return fraction*spec.hp*7121/(spec.redline*.9)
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
    if(input.reverse && Math.abs(speed)<1.6)gear=-1
    if(!input.reverse && input.gas && gear===-1 && speed> -1.6)gear=1
    if(gear>0) {
      if(manual) {
        if(input.shift>0 && gear<6)gear++
        if(input.shift<0 && gear>1 && rpm(gear-1)<spec.redline)gear--
      } else if(gear<6 && rpm(gear)>spec.redline*.94)gear++
      else if(gear>1 && rpm(gear)<spec.redline*.53)gear--
    }
    if(gear!==car.gear)car.shifting=spec.shift
  }
  car.gear=gear
  const throttle=gear===-1?input.reverse:input.gas
  const rev=rpm(gear)
  car.rpm=clamp(rev+(throttle?car.slip*1240:0),980,spec.redline)
  car.throttle=!!throttle && !car.shifting && !input.brake && rev<spec.redline && !(gear===-1 && speed< -16)
  return car.throttle ? torque(spec,car.rpm)*ratio(gear)*.91/radius : 0
}

// Pure pursuit supplies a steer angle, never a change of position or heading.
export function pursuit(car,circuit,offset=0) {
  const ahead=clamp(5+car.speed*.34,7,27)
  const target=circuit.track(car.distance+ahead,offset)
  const dx=target.x-car.x,dz=target.z-car.z
  return Math.atan2(5.5*(dz*Math.cos(car.yaw)-dx*Math.sin(car.yaw)),dx*dx+dz*dz)
}
export function drive(body,car,race,input) {
  const {spec}=car,{circuit,aids}=race
  const a=body.rotation(),c=Math.cos(a),s=Math.sin(a),v=body.linvel(),yaw=body.angvel()
  const u=v.x*c+v.y*s,lateral=v.y*c-v.x*s
  const driveForce=gearing(car,u,input,aids.manual)
  const reversing=input.reverse || u< -1
  const steerLimit=.52/(1+Math.abs(u)*.099)
  const assist=aids.steering && !reversing && !input.slide && Math.abs(car.angle)<1.1
  const base=assist?pursuit(car,circuit,clamp(car.lane*.32,-2.8,2.8))*1.34:0
  const requested=clamp(base+input.turn*steerLimit,-.57,.57)
  car.steer+=(requested-car.steer)*dt*14
  const brake=input.brake || (input.reverse && u>1) || (input.gas && u< -1)
  car.brake=!!(brake||input.slide)
  car.abs=car.tcs=car.esc=false
  const road=circuit.track(car.distance)
  const weight=spec.kg*9.81
  const aero=u*u*(.25+spec.build.wing*.105)
  const longLoad=spec.kg*car.ax*.47/2.76,sideLoad=spec.kg*car.ay*.44/1.81
  let forceX=0,forceY=0,moment=0,maxSlip=0
  for(let i=0;i<4;i++) {
    const front=i<2,side=i%2?1:-1,wheel=car.wheels[i]
    const x=front?1.38:-1.38,y=side*.905
    const lane=car.lane+y*Math.cos(car.angle)+x*Math.sin(car.angle)
    const edge=Math.abs(lane)
    const kerb=edge>7.49 && edge<8.38
    const bump=kerb?.044+.016*Math.sin((car.distance+x)*8):0
    const transfer=(front?-longLoad:longLoad)*.5-side*sideLoad*.5
    const spring=spec.spring*48500, damper=4900*Math.sqrt(spec.spring)
    const change=transfer+aero*.25+spring*(bump-wheel.compression)-damper*wheel.rate
    wheel.rate+=change/(spec.kg*.25)*dt
    wheel.compression=clamp(wheel.compression+wheel.rate*dt,-.12,.135)
    const load=Math.max(0,weight*.25+spring*wheel.compression+damper*wheel.rate)
    const friction=spec.grip*race.grip*(edge>halfWidth+.88?.53:kerb?.81:1)
    const traction=load*friction
    const angle=front?car.steer:0,cs=Math.cos(angle),sn=Math.sin(angle)
    const along=(u-yaw*y)*cs+(lateral+yaw*x)*sn
    const across=(lateral+yaw*x)*cs-(u-yaw*y)*sn
    const slipAngle=Math.atan2(across,Math.max(4,Math.abs(along)))
    const hand=input.slide && !front
    const reserve=clamp(1-Math.abs(slipAngle)*3.4,.42,.92)
    const drive=driveForce*(front?spec.bias:1-spec.bias)*.5
    let longitudinal=drive
    if(Math.abs(drive)>traction*reserve && aids.tcs) {
      longitudinal=Math.sign(drive)*traction*reserve
      car.tcs=true
    }
    if(brake || hand) {
      const demand=hand?weight*.7:weight*(front?.5:.34)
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
    forceX+=localX;forceY+=localY;moment+=x*localY-y*localX
    wheel.spin+=(locked?0:along+Math.sign(drive)*slip*12)*dt/radius
    wheel.slip=Math.max(slip,Math.abs(slipAngle)*Math.min(2,car.speed*.1))
    maxSlip=Math.max(wheel.slip,maxSlip)
  }
  if(aids.esc && !input.slide) {
    const desired=clamp(u*Math.tan(car.steer)/2.76,-14/Math.max(6,car.speed),14/Math.max(6,car.speed))
    const correction=clamp((desired-yaw)*4+lateral*Math.sign(u)*.35,-4,4)
    moment+=correction*spec.kg*1.6
    car.esc=Math.abs(correction)>1
  }
  car.slip=maxSlip
  car.heat=clamp(car.heat+dt*((car.brake?car.speed*.044:0)-.24),0,1)
  const off=Math.abs(car.lane)>8.4
  forceX-=u*Math.abs(u)*(.4+spec.build.wing*.034)+clamp(u*6,-1,1)*spec.kg*(off?4:.21)
  if(!car.throttle && car.speed<.15)forceX-=u*spec.kg*15
  car.ax+=(forceX/spec.kg-car.ax)*.09
  car.ay+=(forceY/spec.kg-car.ay)*.09
  const hill=car.speed>.1 || car.throttle ? weight*road.slope:0
  body.applyImpulse({x:(forceX*c-forceY*s-hill*road.dx)*dt,y:(forceY*c+forceX*s-hill*road.dz)*dt},true)
  body.applyTorqueImpulse(moment*dt,true)
}
