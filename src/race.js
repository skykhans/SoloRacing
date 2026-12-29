import { circuits, clamp, wrap } from './track.js'
import { spec, factory } from './career.js'
import { createWorld, attachCar, drive, wheels, dt } from './physics.js'

function entrant(id,vehicle,circuit,solo) {
  const grid=id?id-1:solo?0:5
  const distance=-3-grid*7,lane=solo?0:grid%2?-2.35:2.35
  const q=circuit.track(distance,lane)
  return {id,spec:vehicle,distance,lane,x:q.x,z:q.z,yaw:Math.atan2(q.dz,q.dx),angle:0,speed:0,gear:1,rpm:980,
    shifting:0,steer:0,slip:0,heat:0,ax:0,ay:0,wheels:wheels(),splits:[],brake:false,path:lane}
}

export class Race {
  constructor({laps=1,difficulty=1,solo=false,course=0,weather=0,vehicle=spec(0),aids={}}={}) {
    this.circuit=circuits[course]
    this.weather=weather
    this.grip=weather===3?.70:1
    this.aids={abs:true,tcs:true,esc:true,steering:true,manual:false,...aids}
    this.laps=laps
    this.difficulty=difficulty
    this.player=entrant(0,vehicle,this.circuit,solo)
    this.others=solo?[]:[2,3,0,1,2].map((model,i)=>entrant(i+1,spec(model,{...factory(model),color:i+1}),this.circuit))
    this.cars=[this.player,...this.others]
    this.world=createWorld(this.circuit)
    this.bodies=this.cars.map(car=>attachCar(this.world,car,this.circuit.track))
    this.elapsed=this.lapStart=this.impact=this.collisions=this.tick=0
    this.times=[]
    this.sectors=[]
    this.replay=new Replay(this)
  }
  get standings() {
    return [...this.cars].sort((a,b)=>a.finish&&b.finish?a.finish-b.finish:b.distance-a.distance)
  }
  get place(){return this.standings.indexOf(this.player)+1}
  get finished(){return this.times.length===this.laps}
  get gap() {
    const order=this.standings
    if(order.length<2)return null
    const ahead=order[0]===this.player
    const other=ahead?order[1]:order[0]
    const index=Math.min(this.player.splits.length,other.splits.length)-1
    if(index<0)return null
    return {ahead,time:Math.abs(this.player.splits[index]-other.splits[index])}
  }
  resetCar() {
    const car=this.player,body=this.bodies[0]
    const q=this.circuit.track(car.distance)
    const open=[0,-3,3,-6,6].find(lane=>this.others.every(o=>Math.abs(o.lane-lane)>2.2 || Math.hypot(o.x-q.x,o.z-q.z)>7))
    const lane=open??0,p=this.circuit.track(car.distance,lane)
    Object.assign(car,{lane,x:p.x,z:p.z,yaw:Math.atan2(p.dz,p.dx),angle:0,speed:0,gear:1,steer:0,ax:0,ay:0,slip:0,wheels:wheels()})
    body.setTranslation({x:p.x,y:p.z},true)
    body.setRotation(car.yaw,true)
    body.setLinvel({x:0,y:0},true)
    body.setAngvel(0,true)
  }
  update(input) {
    if(this.finished)return
    const p=this.player,body=this.bodies[0]
    this.impact=Math.max(0,this.impact-dt*3)
    drive(body,p,this,input)
    const before=body.linvel()
    for(const ai of this.others)if(!ai.retired)this.driveAI(ai)
    this.world.step()
    this.elapsed=++this.tick*dt
    const v=body.linvel()
    const hit=Math.hypot(v.x-before.x,v.y-before.y)
    if(hit>1.6) {
      if(this.impact===0)this.collisions++
      this.impact=clamp(hit/10,.3,1)
    }
    for(const car of this.cars) {
      if(car.retired)continue
      const b=this.bodies[car.id],pos=b.translation(),vel=b.linvel()
      const {distance,lane,heading}=this.circuit.project(pos.x,pos.y,car.distance)
      const speed=Math.hypot(vel.x,vel.y)
      Object.assign(car,{distance,lane,x:pos.x,z:pos.y,yaw:b.rotation(),speed,angle:wrap(b.rotation()-heading)})
      if(distance>=car.splits.length*20)car.splits.push(this.elapsed)
      if(distance>=this.circuit.length*this.laps && !car.finish)car.finish=this.elapsed
      if(car.id && distance>=this.circuit.length*this.laps+150) {
        car.retired=true
        b.setEnabled(false)
      }
    }
    if(p.distance>=this.circuit.length*(this.sectors.length+1)/3) {
      const last=this.sectors.at(-1)
      this.sectors.push({at:this.elapsed,time:this.elapsed-(last?.at??0)})
      if(this.sectors.length%3===0) {
        this.times.push(this.elapsed-this.lapStart)
        this.lapStart=this.elapsed
      }
    }
    if(this.tick%8===0 || this.finished)this.replay.record(this)
  }
  driveAI(ai) {
    const {circuit}=this,b=this.bodies[ai.id],v=b.linvel()
    const pace=[.65,.81,.96][this.difficulty]-.018*(ai.id-1)
    let target=circuit.targetSpeed(ai.distance,13*this.grip)*pace
    let lane=circuit.line(ai.distance+15)*.74+Math.sin(ai.distance*.018+ai.id)*.45
    for(const other of this.cars) {
      if(other===ai || other.retired)continue
      const diff=other.distance-ai.distance
      const gap=diff-Math.round(diff/circuit.length)*circuit.length
      const side=ai.lane-other.lane
      if(gap> -5 && gap<30 && Math.abs(side)<3.3) {
        const dir=Math.abs(other.lane)>4?-Math.sign(other.lane):Math.sign(side||ai.lane||1)
        lane=other.lane+dir*3.55
        if(gap>0 && gap<12 && Math.abs(side)<2.45)target=Math.min(target,other.speed*.93)
      } else if(gap> -21 && gap< -6 && other.speed>ai.speed && Math.abs(side)>1.4) {
        lane=ai.lane-clamp(side,-1.3,1.3)
      }
    }
    ai.path+=clamp(lane-ai.path,-4.3,4.3)*dt
    ai.path=clamp(ai.path,-5.9,5.9)
    const q=circuit.track(ai.distance),ahead=circuit.track(ai.distance+Math.max(6,ai.speed*.23),ai.path)
    const heading=Math.atan2(q.dz,q.dx)
    const error=clamp((ai.path-ai.lane)*1.65,-7,7)
    const along=v.x*q.dx+v.y*q.dz,side=v.y*q.dx-v.x*q.dz
    const fx=clamp((target-along)*5,-15*this.grip,(10.4-ai.speed*.093)*pace)
    const fy=clamp((error-side)*6+q.bend*along*along,-21,21)
    b.applyImpulse({x:(q.dx*fx-q.dz*fy)*dt*ai.spec.kg,y:(q.dz*fx+q.dx*fy)*dt*ai.spec.kg},true)
    const desired=heading+clamp(wrap(Math.atan2(ahead.z-ai.z,ahead.x-ai.x)-heading),-.25,.25)
    b.setAngvel(clamp(wrap(desired-ai.yaw)*9,-3,3))
    ai.brake=fx< -2
    ai.steer=Math.atan(q.bend*2.75)
    ai.heat=clamp(ai.heat+dt*(ai.brake?1.28:-.26),0,1)
    for(const wheel of ai.wheels)wheel.spin+=ai.speed*dt/.365
  }
  dispose(){this.world.free()}
}

// 15 Hz pose samples, interpolated independently of the physics step during playback.
const fields=['x','z','distance','lane','yaw','angle','speed','steer','rpm','gear','heat','brake','slip','retired']
const stride=fields.length+8
class Replay {
  constructor(race) {
    this.frames=[]
    this.circuit=race.circuit
    this.weather=race.weather
    this.cars=race.cars.map(c=>({...c,wheels:wheels()}))
    this.player=this.cars[0]
    this.impact=0
    this.record(race)
  }
  record(race) {
    const frame=new Float32Array(stride*race.cars.length)
    for(const car of race.cars) {
      let n=car.id*stride
      for(const key of fields)frame[n++]=car[key]||0
      for(const w of car.wheels){frame[n++]=w.compression;frame[n++]=w.spin}
    }
    this.frames.push(frame)
    this.duration=race.elapsed
  }
  seek(time) {
    this.elapsed=clamp(time,0,this.duration)
    const t=this.elapsed*15,i=Math.min(Math.floor(t),this.frames.length-2)
    const a=this.frames[i],b=this.frames[i+1],f=(t-i)/Math.min(1,this.duration*15-i)
    const mix=(j,angle=false)=>a[j]+(angle?wrap(b[j]-a[j]):b[j]-a[j])*f
    for(const car of this.cars) {
      let n=car.id*stride
      for(const key of fields)car[key]=mix(n++,key==='yaw'||key==='angle')
      for(const w of car.wheels){w.compression=mix(n++);w.spin=mix(n++)}
    }
  }
}
