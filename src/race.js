import { circuits, clamp, wrap, inTrackTunnel } from './track.js'
import { spec, factory } from './career.js'
import { createWorld, attachCar, drive, wheels, dt, vehicleState, rotation, syncCar, impact, driveOpponent } from './physics.js'

function entrant(id,vehicle,circuit,solo) {
  const grid=id?id-1:solo?0:5
  const distance=-3-grid*7,lane=solo?0:grid%2?-2.35:2.35
  const q=circuit.track(distance,lane)
  return {...vehicleState(vehicle,q.x,q.z,Math.atan2(q.dz,q.dx),q),id,distance,lane,splits:[],path:lane}
}

export class Race {
  constructor({laps=1,difficulty=1,solo=false,course=0,weather=0,vehicle=spec(0),aids={},trial=false,ghost}={}) {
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
    this.bodies=this.cars.map(car=>attachCar(this.world,car))
    this.elapsed=this.lapStart=this.impact=this.collisions=this.tick=0
    this.times=[]
    this.sectors=[]
    this.replay=new Replay(this)
    if(trial)this.trial=new TimeTrial(this,ghost)
  }
  get standings() {
    return [...this.cars].sort((a,b)=>a.finish&&b.finish?a.finish-b.finish:b.distance-a.distance)
  }
  get place(){return this.standings.indexOf(this.player)+1}
  get finished(){return this.times.length===this.laps}
  get covered(){return inTrackTunnel(this.circuit.id,this.player.distance%this.circuit.length)}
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
    this.impact=0
    const car=this.player,body=this.bodies[0]
    const q=this.circuit.track(car.distance)
    const nearby=this.others.filter(o=>!o.retired && Math.hypot(o.x-q.x,o.z-q.z)<7)
    const clearance=lane=>Math.min(3,...nearby.map(o=>Math.abs(o.lane-lane)))
    const lane=[0,-3,3,-6,6].sort((a,b)=>clearance(b)-clearance(a))[0],p=this.circuit.track(car.distance,lane)
    const state=vehicleState(car.spec,p.x,p.z,Math.atan2(p.dz,p.dx),p)
    Object.assign(car,state,{lane,distance:car.distance})
    body.setTranslation(car,true)
    body.setRotation(rotation(car.yaw,car.pitch),true)
    body.setLinvel({x:0,y:0,z:0},true)
    body.setAngvel({x:0,y:0,z:0},true)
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
    const hit=impact(body,p,before)
    if(hit>1.6) {
      if(this.impact===0)this.collisions++
      this.impact=clamp(hit/10,.3,1)
    }
    for(const car of this.cars) {
      if(car.retired)continue
      const b=this.bodies[car.id]
      syncCar(b,car)
      const {distance,lane,heading}=this.circuit.project(car.x,car.z,car.distance)
      Object.assign(car,{distance,lane,angle:wrap(car.yaw-heading)})
      if(distance>=car.splits.length*20)car.splits.push(this.elapsed)
      if(distance>=this.circuit.length*this.laps && !car.finish)car.finish=this.elapsed
      if(car.id && distance>=this.circuit.length*this.laps+150) {
        car.retired=true
        b.setEnabled(false)
      }
    }
    this.trial?.sample(this)
    if(p.distance>=this.circuit.length*(this.sectors.length+1)/3) {
      const last=this.sectors.at(-1)
      this.sectors.push({at:this.elapsed,time:this.elapsed-(last?.at??0)})
      if(this.sectors.length%3===0) {
        this.times.push(this.elapsed-this.lapStart)
        this.lapStart=this.elapsed
        this.trial?.finishLap(this)
      }
    }
    if(this.tick%8===0 || this.finished)this.replay.record(this)
  }
  driveAI(ai) {
    const {circuit}=this,b=this.bodies[ai.id],v=b.linvel()
    const pace=[.65,.81,.96][this.difficulty]-.018*(ai.id-1)
    let target=circuit.targetSpeed(ai.distance,13*this.grip)*pace
    const horizon=clamp(ai.speed*.68,12,43)
    const apex=circuit.line(ai.distance+horizon)*.81
    const gaps=this.cars.filter(o=>o!==ai&&!o.retired).map(other=>{
      const d=other.distance-ai.distance
      const gap=d-Math.round(d/circuit.length)*circuit.length
      return {other,gap,closing:ai.speed-other.speed}
    }).filter(o=>Math.abs(o.gap)<48)
    const threat=gaps.find(o=>o.gap< -6&&o.gap> -21&&o.closing< -1.5)
    const leader=gaps.filter(o=>o.gap>0&&o.gap<horizon+6&&Math.abs(o.other.lane-ai.lane)<3.2)
      .sort((a,b)=>a.gap-b.gap)[0]
    if(ai.pass && !gaps.some(o=>o.other===ai.pass && o.gap> -7 && o.gap<40))ai.pass=null
    if(leader && !ai.pass && (leader.closing>.45 || leader.gap<12)){
      const lanes=[-1,1].map(dir=>leader.other.lane+3.55*dir).filter(x=>Math.abs(x)<6.1)
      const score=x=>Math.abs(x-apex)+gaps.reduce((cost,o)=>cost+(Math.abs(o.gap-o.closing*.7)<13 && Math.abs(x-o.other.lane)<2.8?14:0),0)
      const choice=lanes.sort((a,b)=>score(a)-score(b))[0]
      if(score(choice)<14){ai.pass=leader.other;ai.passLane=choice}
    }
    let lane=apex
    if(ai.pass)lane=ai.passLane
    else if(threat && !leader)lane+=clamp(threat.other.lane-ai.path,-1.25,1.25)
    for(const {other,gap,closing} of gaps){
      if(Math.abs(gap)<5.5 && Math.abs(other.lane-ai.lane)<3.35)lane=other.lane+Math.sign(ai.lane-other.lane||ai.id-other.id)*3.45
      if(gap>0 && gap<8+Math.max(0,closing)*.85 && Math.abs(ai.lane-other.lane)<2.35)
        target=Math.min(target,Math.max(0,other.speed+(gap-7)*.9))
    }
    ai.path+=clamp(lane-ai.path,-4.3,4.3)*dt
    ai.path=clamp(ai.path,-5.9,5.9)
    const q=circuit.track(ai.distance),ahead=circuit.track(ai.distance+Math.max(6,ai.speed*.23),ai.path)
    const heading=Math.atan2(q.dz,q.dx)
    const error=clamp((ai.path-ai.lane)*1.65,-7,7)
    const along=v.x*q.dx+v.z*q.dz,side=v.z*q.dx-v.x*q.dz
    const fx=clamp((target-along)*5,-15*this.grip,(10.4-ai.speed*.093)*pace)
    const fy=clamp((error-side)*6+q.bend*along*along,-21,21)
    const desired=heading+clamp(wrap(Math.atan2(ahead.z-ai.z,ahead.x-ai.x)-heading),-.25,.25)
    driveOpponent(b,ai,this,q.dx*fx-q.dz*fy,q.dz*fx+q.dx*fy,clamp(wrap(desired-ai.yaw)*9,-3,3))
    ai.brake=fx< -2
    ai.steer=Math.atan(q.bend*2.75)
    ai.heat=clamp(ai.heat+dt*(ai.brake?1.28:-.26),0,1)
    for(const wheel of ai.wheels)wheel.spin+=ai.speed*dt/.365
  }
  dispose(){this.world.free()}
}

// Lap-relative poses keep the ghost independent of the full race replay and collision world.
const poseKeys=['x','y','z','yaw','pitch','roll','steer']
class TimeTrial {
  constructor(race,best) {
    this.best=best
    this.pose=vehicleState(race.player.spec,0,0,0)
    this.beginLap(race)
  }
  beginLap(race) {
    this.frames=[]
    this.splits=[]
    this.startTick=race.tick
    this.delta=null
    this.sample(race)
  }
  sample(race) {
    const p=race.player,d=p.distance-race.times.length*race.circuit.length
    if((race.tick-this.startTick)%8===0)for(const k of poseKeys)this.frames.push(p[k])
    if(d>=this.splits.length*20){
      const t=race.elapsed-race.lapStart,i=this.splits.length
      this.splits.push(t)
      if(this.best?.splits[i]!==undefined)this.delta=t-this.best.splits[i]
    }
  }
  finishLap(race) {
    const time=race.times.at(-1)
    if(!this.best || time<this.best.time){
      if((race.tick-this.startTick)%8)for(const k of poseKeys)this.frames.push(race.player[k])
      this.best={time,frames:new Float32Array(this.frames),splits:new Float32Array(this.splits)}
    }
    if(!race.finished)this.beginLap(race)
  }
  at(time) {
    const best=this.best
    if(!best || time>=best.time)return null
    const n=poseKeys.length,t=time*15,i=Math.floor(t),f=(t-i)/Math.min(1,best.time*15-i)
    for(let j=0;j<n;j++){
      const index=i*n+j,a=best.frames[index],diff=best.frames[index+n]-a
      this.pose[poseKeys[j]]=a+f*(j>=3?wrap(diff):diff)
    }
    return this.pose
  }
}

// 15 Hz pose samples, interpolated independently of the physics step during playback.
const fields=['x','y','z','pitch','roll','damage','hitX','hitZ','grounded','distance','lane','yaw','angle','speed','steer','rpm','gear','heat','brake','slip','retired','ax','ay','drift','shifting']
const stride=fields.length+12
class Replay {
  get covered(){return inTrackTunnel(this.circuit.id,this.player.distance%this.circuit.length)}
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
    const frame=new Float32Array(stride*race.cars.length+1)
    frame[frame.length-1]=race.impact
    for(const car of race.cars) {
      let n=car.id*stride
      for(const key of fields)frame[n++]=car[key]||0
      for(const w of car.wheels){frame[n++]=w.compression;frame[n++]=w.spin;frame[n++]=w.slip}
    }
    this.frames.push(frame)
    this.duration=race.elapsed
  }
  seek(time) {
    this.elapsed=clamp(time,0,this.duration)
    const t=this.elapsed*15,i=Math.min(Math.floor(t),this.frames.length-2)
    const a=this.frames[i],b=this.frames[i+1],f=(t-i)/Math.min(1,this.duration*15-i)
    const mix=(j,angle=false)=>a[j]+(angle?wrap(b[j]-a[j]):b[j]-a[j])*f
    this.impact=mix(a.length-1)
    for(const car of this.cars) {
      let n=car.id*stride
      for(const key of fields){
        car[key]=['brake','gear','retired','damage','hitX','hitZ','grounded'].includes(key)?(f<.5?a:b)[n]:mix(n,['yaw','angle','pitch','roll'].includes(key))
        n++
      }
      for(const w of car.wheels){w.compression=mix(n++);w.spin=mix(n++);w.slip=mix(n++)}
    }
  }
}
