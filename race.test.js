import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from './src/race.js'
import { circuits } from './src/track.js'
import { initPhysics,dt,torque } from './src/physics.js'
import { spec,factory,newProfile,events,purchase,complete } from './src/career.js'
import { City,jobs,route,signal,ramp,blocks,navigation } from './src/city.js'
import { ring,ringIndex,workshop,garageMouth,meet,speedGates,lapStart,lapGates } from './src/roads.js'
import { Controller } from './src/gamepad.js'
import { wiperPhase } from './src/effects.js'

await initPhysics()
const gas={gas:true,turn:0},idle={gas:false,brake:false,turn:0}
function session(t,config={},street=false){
  const game=street?new City({vehicle:spec(0),aids:{abs:true,tcs:true,esc:true},weather:1,...config}):new Race(config)
  t.after(()=>game.dispose())
  return game
}
function run(game,seconds,input=idle){
  for(let i=0;i<Math.round(seconds/dt);i++)game.update(input)
}
function finish(race){
  const p=race.player
  while(!race.finished && race.elapsed<150*race.laps){
    const brake=p.speed>race.circuit.targetSpeed(p.distance,10.4*race.grip)
    race.update({gas:!brake,brake,turn:0})
  }
  assert.ok(race.finished)
}
for(const c of circuits)test(`${c.name} · closed road, complete lap and replay`,t=>{
  const a=c.track(-3),b=c.track(c.length-3)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-6)
  for(let d=-10;d<c.length;d+=17){
    const q=c.track(d,4.5),s=c.project(q.x,q.z,d-.52)
    assert.ok(Math.abs(s.distance-d)<.01 && Math.abs(s.lane-4.5)<.01)
  }
  const race=session(t,{course:c.id,solo:true,weather:c.id===1?3:c.weather})
  finish(race);assert.equal(race.collisions,0);assert.equal(race.sectors.length,3)
  assert.ok(Math.abs(race.sectors.reduce((n,s)=>n+s.time,0)-race.elapsed)<.001)
  const replay=race.replay
  replay.seek(race.elapsed/2);assert.ok(replay.player.speed>0 && Number.isInteger(replay.player.gear))
  replay.seek(race.elapsed);assert.ok(Math.abs(replay.player.distance-race.player.distance)<.002)
  replay.seek(0);assert.equal(replay.player.distance,-3)
})
test('reverse across the grid never awards a lap, manual shift and recovery',t=>{
  const race=session(t,{solo:true,aids:{manual:true,steering:false}}),p=race.player
  run(race,1.4,gas);assert.ok(p.distance>0)
  run(race,3,{reverse:true,turn:0});assert.ok(p.distance<0);assert.equal(p.gear,-1)
  run(race,2.8,gas);assert.equal(p.gear,1);assert.equal(race.times.length,0)
  race.update({...gas,shift:1});assert.equal(p.gear,2)
  run(race,.4);race.update({...idle,shift:-1});assert.equal(p.gear,1)
  for(let i=0;i<600&&!race.collisions;i++)race.update({...gas,turn:1})
  assert.ok(race.collisions>0);assert.ok(Math.abs(p.lane)<10)
  const distance=p.distance;race.resetCar();assert.equal(p.distance,distance);assert.equal(p.speed,0);assert.equal(p.lane,0)
})
test('tyre slip follows the driven axle and load transfers under braking',t=>{
  for(const id of [0,1,2]){
    const r=session(t,{solo:true,vehicle:spec(id),aids:{tcs:false,steering:false}}),p=r.player
    run(r,1.16,gas);const [front,,rear]=p.wheels
    if(id===0)assert.ok(rear.slip>front.slip+.2)
    if(id===1)assert.ok(front.slip>rear.slip+.2)
    if(id===2)assert.ok(p.speed>11)
    assert.ok(rear.compression>front.compression);assert.equal(p.tcs,false)
    run(r,.22,{brake:true,turn:0});assert.ok(p.abs&&front.compression>rear.compression)
    const spin=rear.spin;run(r,.13,{turn:1,slide:true});assert.equal(spin,rear.spin)
    assert.ok(torque(p.spec,p.spec.redline*.7)>torque(p.spec,980))
  }
})
test('wet grip, ABS and TCS alter acceleration and braking',t=>{
  const distances=[0,3].map(weather=>{
    const r=session(t,{weather,solo:true}),p=r.player
    r.update(gas);assert.ok(p.tcs)
    while(p.speed<20 && r.elapsed<12)r.update(gas)
    const start=p.distance;run(r,3.6,{turn:0,brake:true});return p.distance-start
  });assert.ok(distances[1]>distances[0]*1.25)
})
test('opponents scale with difficulty, standings freeze and time gaps use shared splits',t=>{
  const leads=[0,1,2].map(difficulty=>{
    const r=session(t,{difficulty});run(r,5);assert.equal(r.place,6);return r.others[0].distance
  });assert.ok(leads[2]>leads[1]&&leads[1]>leads[0])
  const r=session(t,{laps:2,difficulty:0});finish(r)
  assert.equal(r.place,1);assert.equal(r.times.length,2);assert.ok(r.gap.ahead)
  const elapsed=r.elapsed;r.update(gas);assert.equal(elapsed,r.elapsed);assert.equal(r.sectors.length,6)
})
test('purchases enforce balance, ownership, level gates and upgrade caps',()=>{
  const p=newProfile();assert.ok(!purchase(p,3));assert.ok(!purchase(p,1,0))
  assert.ok(purchase(p,1));assert.equal(p.credits,2500);assert.equal(p.selected,1)
  assert.ok(purchase(p,1,0));assert.ok(!purchase(p,1,1));assert.equal(p.credits,700)
  assert.ok(purchase(p,0));p.credits=100000;assert.ok(!purchase(p,3))
  for(let i=0;i<4;i++){for(let n=0;n<3;n++)assert.ok(purchase(p,0,i));assert.ok(!purchase(p,0,i))}
  const upgraded=spec(0,p.garage[0]),base=spec(0,factory(0))
  assert.ok(upgraded.hp>base.hp&&upgraded.grip>base.grip&&upgraded.spring>base.spring&&upgraded.shift<base.shift)
})
test('first clear pays once per event, championship requires outright points lead',()=>{
  const profile=newProfile(),standings=Array.from({length:6},(_,id)=>({id}))
  const result={place:1,others:[],standings,elapsed:117,weather:0,collisions:0}
  complete(profile,result,0);assert.equal(profile.level,0);result.elapsed=94
  assert.equal(complete(profile,result,0).amount,1300+events[0].prize);assert.equal(complete(profile,result,0).amount,1300)
  result.others=standings.slice(1)
  for(let i=1;i<4;i++)complete(profile,result,i)
  assert.equal(profile.level,4)
  for(let round=0;round<3;round++)complete(profile,{...result,place:2,standings:[standings[1],standings[0],...standings.slice(2)]},4)
  assert.equal(profile.level,4);assert.equal(profile.round,0)
  for(let round=0;round<3;round++){
    const {amount}=complete(profile,result,4);assert.equal(amount,3600+(round===2?events[4].prize:0))
  }
  assert.ok(profile.points.every(n=>n===0));assert.equal(profile.level,5);assert.ok(profile.medals.includes('联赛冠军'))
})
test('walk to a different car and drive away, moving car prevents exit',t=>{
  const city=session(t,{},true);run(city,.1);const original=city.active;city.interact();assert.equal(city.active,null)
  run(city,1.8,gas);run(city,1.3,{...idle,turn:1});city.interact()
  assert.notEqual(city.active,original);assert.equal(city.active.spec.id,2);run(city,1,gas);city.interact();assert.ok(city.active)
  assert.ok(route(city.player,jobs[1].points[0]).length>1)
})
test('street delivery completes from keyboard input and reports one reward',t=>{
  const city=session(t,{},true);city.accept(0)
  run(city,17,gas);assert.equal(city.reward,jobs[0]);assert.equal(city.job,null);city.reward=null;run(city,.5);assert.equal(city.reward,null)
})
test('pursuit can end in a capture or a clean escape',t=>{
  const stopped=session(t,{},true);stopped.accept(3);run(stopped,14)
  assert.equal(stopped.job,null);assert.equal(stopped.wanted,0);assert.equal(stopped.reward,null)
  const fast=session(t,{},true);fast.accept(3);assert.equal(fast.patrol.length,2);run(fast,17,gas)
  assert.equal(fast.wanted,0);assert.equal(fast.patrol.length,0);assert.ok(fast.job)
})
test('on-foot checkpoint requires leaving the car, mission timeout is unpaid',t=>{
  const city=session(t,{},true);city.accept(2)
  Object.assign(city.player,city.objective);city.objectives();assert.equal(city.step,1)
  Object.assign(city.player,city.objective);city.objectives();assert.equal(city.step,1)
  city.interact();city.objectives();assert.equal(city.step,2);assert.equal(city.reward,null)
  city.elapsed=city.deadline+1;city.objectives();assert.equal(city.job,null);assert.equal(city.reward,null)
})

test('independent contacts, airborne launch and landing complete the north ring jump',t=>{
  const city=session(t,{},true),p=city.player
  p.body.setTranslation({x:-480,y:.51,z:ramp.z},true)
  city.accept(5)
  let peak=0,split=false,air=false
  while(city.elapsed<22 && !city.reward){
    city.update(p.speed<40?gas:idle)
    peak=Math.max(peak,p.y)
    if(p.grounded===2)split=true
    if(!p.grounded){
      air=true
      assert.ok(p.wheels.every(w=>w.load===0 && !w.contact))
    }
  }
  assert.ok(split && air && peak>5 && city.airtime>1)
  assert.equal(p.grounded,4);assert.equal(city.reward,jobs[5])
})
test('street damage is directional, rollover is physical and recovery restores four contacts',t=>{
  const city=session(t,{},true),p=city.player
  p.body.setTranslation({x:648,y:.51,z:0},true)
  p.body.setLinvel({x:28,y:0,z:0},true)
  run(city,.43)
  assert.ok(p.damage>.1 && p.hitX>.9 && Number.isFinite(p.hitZ))
  p.body.setTranslation({x:600,y:2,z:0},true)
  p.body.setRotation({x:1,y:0,z:0,w:0},true)
  p.body.setLinvel({x:0,y:0,z:0},true)
  p.body.setAngvel({x:0,y:0,z:0},true)
  run(city,1.5)
  assert.equal(p.grounded,0);assert.ok(p.y<1.2)
  city.interact();assert.equal(city.active,p)
  city.resetCar();run(city,.2)
  assert.equal(p.grounded,4);assert.equal(p.damage,0);assert.ok(Math.abs(p.roll)<.03)
})
test('replay restores vertical motion, wheel slip and damage after hitting the barrier',t=>{
  const race=session(t,{solo:true,aids:{steering:false}}),p=race.player
  run(race,1.8,gas)
  for(let i=0;i<480 && !race.collisions;i++)race.update({...gas,turn:1})
  while(race.tick%8)race.update(idle)
  assert.ok(p.damage>0)
  race.replay.seek(race.elapsed)
  const q=race.replay.player
  for(const field of ['pitch','roll','damage','hitX','hitZ','y'])assert.ok(Math.abs(p[field]-q[field])<.0001)
  assert.ok(Math.abs(q.wheels[2].slip-p.wheels[2].slip)<.0001)
  race.replay.seek(0);assert.equal(q.damage,0)
})
test('all four factory and tuned cars can finish a garage launch',t=>{
  for(const id of [0,1,2,3])for(const level of [0,3]){
    const build={...factory(id),levels:Array(4).fill(level)}
    const r=session(t,{solo:true,course:4,vehicle:spec(id,build)})
    while(r.player.speed<100/3.6 && r.elapsed<9)r.update(gas)
    assert.ok(r.player.speed>=100/3.6);assert.equal(r.collisions,0)
  }
})
test('cross traffic phases do not overlap and all mission goals are outside buildings',()=>{
  for(let i=0;i<48;i++){
    const a=signal(160,320,i,true),b=signal(160,320,i,false)
    assert.ok(a==='red'||b==='red')
  }
  assert.equal(blocks.length,64)
  for(const job of jobs)for(const p of job.points)for(const block of blocks)for(const b of block.buildings)
    assert.ok(Math.abs(p.x-b.x)>b.w/2 || Math.abs(p.z-b.z)>b.depth/2)
})
test('story checkpoints require walking and escaping before payout',t=>{
  for(const id of [4,6]){
    const city=session(t,{},true),job=jobs[id]
    city.accept(id)
    for(let i=0;i<job.points.length;i++){
      if(!city.active && !city.onFootGoal){
        const parked=city.cars[0]
        Object.assign(city.walker,{x:parked.x,z:parked.z-1.85})
      }
      if(city.onFootGoal===!!city.active)city.interact()
      assert.equal(!city.active,city.onFootGoal)
      Object.assign(city.player,city.objective)
      if(i===job.chase){
        assert.equal(city.wanted,2);city.objectives();assert.equal(city.step,i)
        city.clearPatrol()
      }
      city.objectives();assert.equal(city.step,i+1)
    }
    assert.equal(city.reward,job)
  }
})

test('time trial reuses a lap across sessions without adding an opponent',t=>{
  const a=session(t,{solo:true,trial:true})
  finish(a)
  const ghost=structuredClone(a.trial.best)
  assert.equal(ghost.time,a.elapsed)
  const b=session(t,{solo:true,trial:true,ghost})
  assert.equal(b.cars.length,1)
  for(const time of [0,ghost.time/2,ghost.time-.001]){
    a.replay.seek(time)
    const pose=b.trial.at(time)
    assert.ok(Math.hypot(pose.x-a.replay.player.x,pose.z-a.replay.player.z)<.01)
  }
  run(b,1);run(b,3,gas)
  assert.ok(b.trial.delta>.9)
  assert.equal(b.trial.at(ghost.time),null)
  assert.equal(a.trial.at(ghost.time),null)
})
test('route hint follows the yellow line, including exits and underground access',()=>{
  const guide=navigation({x:-248,z:5},jobs[4].points[0])
  assert.equal(guide.meters,1049)
  assert.equal(guide.turn,'89 m 左转')
  const tunnel=jobs[7].points[1]
  assert.equal(navigation({x:165,y:11.51,z:-400},tunnel).turn,'')
  assert.equal(navigation({x:248,y:-4.29,z:80},tunnel).path[1],garageMouth)
  assert.equal(navigation({x:160,y:.51,z:80},workshop).meters,92)
})
function followRing(c,i,speed){
  const p=c.player,q=ring[(i+4)%ring.length],dx=q.x-p.x,dz=q.z-p.z
  const angle=Math.atan2(dz*Math.cos(p.yaw)-dx*Math.sin(p.yaw),dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw))
  c.update({turn:Math.max(-1,Math.min(1,angle*3.4)),gas:p.speed<speed,brake:p.speed>speed+1})
}
test('north ramp connects to the high speed tunnel through the bank of buildings',t=>{
  const c=session(t,{},true),p=c.player
  p.body.setTranslation({x:1,y:.51,z:-400},true)
  c.accept(7)
  run(c,.1)
  while(!c.reward && c.elapsed<42){
    const i=ringIndex(p)
    followRing(c,i,i>=227?34:21)
  }
  assert.equal(c.reward,jobs[7])
  assert.ok(c.covered && p.y>11 && p.speed*3.6>=110 && p.grounded===4)
  assert.equal(p.damage,0)
  while(p.z<205 && c.elapsed<52)c.update({turn:0,gas:p.speed<35})
  assert.ok(c.sectionBest>100 && c.section.until>c.elapsed)
  assert.equal(c.reward,jobs[7])
})
test('drive down the workshop ramp, park, leave the car and re-enter below grade',t=>{
  const c=session(t,{},true),p=c.player
  p.body.setTranslation({x:160,y:.51,z:80},true)
  for(let i=0;i<1200;i++)c.update({turn:0,gas:p.x<244&&p.speed<12,brake:p.x>=244})
  assert.ok(c.covered&&c.atShop&&p.y< -4&&p.grounded===4)
  c.interact();run(c,1)
  assert.ok(!c.active && c.walker.y< -3)
  c.interact()
  assert.equal(c.active,p)
})
test('street drift needs contact and motion, cancelling removes the rival',t=>{
  const c=session(t,{},true),p=c.player
  c.accept(8)
  Object.assign(p,meet,{speed:16,drift:.45,grounded:0})
  c.objectives()
  assert.equal(c.score,0)
  p.grounded=4
  for(let i=0;i<600;i++)c.objectives()
  assert.equal(c.reward,jobs[8])
  c.reward=null
  c.accept(9)
  Object.assign(p,c.objective,{speed:0,yaw:0})
  c.objectives()
  const body=c.rival.body
  c.endJob()
  assert.ok(!body.isValid()&&!c.job&&!c.reward)
})
test('the rival can finish from either start lane and can be beaten',t=>{
  for(const [z,input] of [[325,idle],[320,idle],[325,gas]]){
    const c=session(t,{},true)
    c.player.body.setTranslation({x:-80,y:.51,z},true)
    c.accept(9)
    run(c,.1)
    assert.ok(c.rival)
    for(let i=0;i<20/dt && c.job;i++)c.update(input)
    assert.ok(!c.job&&!c.rival)
    assert.equal(c.reward,input===gas?jobs[9]:null)
  }
})
test('weather cycle changes grip, fixed weather stays unchanged',t=>{
  const c=session(t,{weather:2,aids:{cycle:1}},true)
  c.tick=180/dt-1
  c.update(idle)
  assert.equal(c.phase,3);assert.equal(c.grip,.7)
  c.tick=360/dt-1
  c.update(idle)
  assert.equal(c.phase,0);assert.equal(c.grip,1)
  const fixed=session(t,{weather:1},true)
  fixed.tick=360/dt-1
  fixed.update(idle)
  assert.equal(fixed.phase,1)
})

test('standard pad uses analog triggers, stick dead zone and single button presses',()=>{
  const pad={axes:[.11,-.57,.57,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))}
  const controller=new Controller()
  pad.buttons[7].value=.52
  pad.buttons[5].pressed=true
  const a=controller.read(pad,false)
  assert.equal(a.turn,0)
  assert.ok(Math.abs(a.gas-.5)<1e-6)
  assert.ok(Math.abs(a.look-.5)<1e-6)
  assert.deepEqual(a.pressed,[5])
  assert.deepEqual(controller.read(pad,false).pressed,[])
  pad.buttons[7].value=0
  pad.buttons[5].pressed=false
  pad.buttons[6].value=.28
  assert.equal(controller.read(pad,false).gas,0)
  pad.buttons[5].pressed=true
  const b=controller.read(pad,true)
  assert.ok(Math.abs(b.gas-.5)<1e-6 && Math.abs(b.brake-.25)<1e-6)
  assert.deepEqual(b.pressed,[5])
  const pulses=[],motor={playEffect:(type,params)=>pulses.push([type,params])}
  for(const now of [0,20,130])controller.vibrate(motor,{impact:.6,player:{slip:0}},now)
  assert.equal(pulses.length,2)
  assert.equal(pulses[0][1].strongMagnitude,.6)
})
test('partial throttle, braking and walking change the actual speed',t=>{
  const full=session(t,{solo:true}),light=session(t,{solo:true}),braking=session(t,{solo:true})
  run(full,2,gas);run(light,2,{gas:.25,turn:0});run(braking,2,gas)
  assert.ok(light.player.speed>0 && light.player.speed<full.player.speed*.65)
  run(full,.5,{brake:true,turn:0});run(braking,.5,{brake:.2,turn:0})
  assert.ok(braking.player.speed>full.player.speed+2)
  const city=session(t,{},true)
  city.interact()
  run(city,.2,{gas:.5,turn:0,look:.5})
  assert.ok(Math.abs(city.player.speed-2.15)<.01 && city.heading>.25)
})
test('rain shelter applies on successive laps and in playback, wipers follow replay time',t=>{
  const r=session(t,{course:1,solo:true,weather:3})
  for(const session of [r,r.replay]){
    for(const [d,covered] of [[510,false],[605,true],[810,false]]){
      session.player.distance=r.circuit.length+d
      assert.equal(session.covered,covered)
    }
  }
  assert.ok(Math.abs(wiperPhase(.45)-wiperPhase(2.25))<1e-6)
})
test('section times interpolate both crossings and preserve the faster result in either direction',t=>{
  const c=session(t,{},true),p=c.player
  Object.assign(p,{x:404,y:11.51})
  const cross=(time,from,to)=>{
    c.elapsed=time
    p.z=to
    c.timeSection(from)
  }
  cross(1,-200.1,-199.9)
  cross(6,-.2,0)
  assert.equal(c.section.remaining,200)
  cross(11,199.95,200.15)
  const best=1440/(10-dt*.25)
  assert.ok(Math.abs(c.sectionBest-best)<1e-6 && c.section.record)
  cross(12,201,201.1)
  assert.equal(c.section.until,17)
  cross(16,200.1,199.9)
  cross(28,-199.9,-200.1)
  assert.ok(Math.abs(c.section.average-120)<1e-6 && !c.section.record)
  assert.ok(Math.abs(c.sectionBest-best)<1e-6)
  assert.equal(c.reward,null)
  assert.equal(navigation({x:0,z:0,y:.51},speedGates[1]).path.at(-1),speedGates[1])
})
test('section excludes the road below, wrong lane, U-turns and resets',t=>{
  const c=session(t,{sectionBest:96},true),p=c.player
  function enter(x,y){
    Object.assign(p,{x,y,z:-199.95})
    c.timeSection(-200.1)
  }
  enter(400,.51);assert.equal(c.section,null)
  enter(410,11.51);assert.equal(c.section,null)
  enter(400,11.51);assert.ok(c.section)
  p.z=-160;c.timeSection(-160.1)
  p.z=-163;c.timeSection(-162.9)
  assert.equal(c.section,null)
  enter(400,11.51);c.resetCar()
  assert.equal(c.section,null)
  assert.equal(c.sectionBest,96)
})

const lapJob=jobs.findIndex(j=>j.lap)
test('a complete driven ring lap includes the speed section and starts another lap at the line',t=>{
  const c=session(t,{},true),p=c.player
  p.body.setTranslation({x:1,y:.51,z:-400},true)
  c.accept(lapJob)
  run(c,.1)
  let start
  while(!c.reward && c.elapsed<130){
    const i=ringIndex(p),side=i%(ring.length/4)
    followRing(c,i,side>8&&side<140?33:21)
    if(c.lap)start??=c.lap.start
  }
  assert.equal(c.reward,jobs[lapJob])
  assert.equal(c.step,1)
  assert.equal(p.damage,0)
  assert.ok(c.sectionBest>100 && start>4)
  assert.equal(c.ringBest.length,4)
  assert.equal(c.ringBest[3],c.lap.start-start)
  assert.deepEqual(c.lap.splits,[])
  const {times}=c.ringBests[c.ringKey]
  assert.equal(times.length,ring.length+1)
  assert.ok(times.every((v,i)=>i===0?v===0:v>times[i-1]))
  assert.deepEqual(c.ringBest,lapGates.map((_,i)=>times[(i+1)*ring.length/4]))
  assert.ok(Math.abs(c.ghostPose.x-p.x)<.1)
  c.reward=null
  run(c,.1,gas)
  assert.equal(c.reward,null)
  assert.ok(c.lap)
})
function passLapPoint(c,index,seconds){
  const p=c.player,{x,z}=p,q=ring[(lapStart+index+ring.length)%ring.length]
  Object.assign(p,{x:q.x,y:q.y+.51,z:q.z})
  c.elapsed+=seconds
  c.timeLap(x,z)
}
test('ring comparisons use the fastest whole lap for the current car and conditions',t=>{
  const c=session(t,{},true)
  c.accept(lapJob)
  passLapPoint(c,-1,1);passLapPoint(c,0,.1)
  for(let i=1;i<=ring.length;i++)passLapPoint(c,i,.14)
  const first=c.ringBest
  const record=c.ringBests[c.ringKey]
  assert.equal(c.lastLap.splits,first)
  for(let i=1;i<=ring.length;i++){
    passLapPoint(c,i,i<=ring.length/4?.1:.17)
    if(i===ring.length/4)assert.ok(c.lap.delta<0)
  }
  assert.ok(c.lastLap.splits[3]>first[3])
  assert.equal(c.ringBest,first)
  assert.equal(c.ringBests[c.ringKey],record)
  const ringBests=structuredClone(c.ringBests)
  c.endJob()
  assert.ok(!c.lap && !c.lastLap && !c.objective)
  assert.deepEqual(session(t,{ringBests},true).ringBest,first)
  for(const options of [{vehicle:spec(1)},{weather:3},{aids:{cycle:1}}])
    assert.equal(session(t,{ringBests,...options},true).ringBest,undefined)
})
test('ring ghost interpolates a saved line and compares progress between gates',t=>{
  const a=session(t,{},true)
  a.accept(lapJob)
  passLapPoint(a,-1,1)
  Object.assign(a.player,{yaw:Math.PI-.1,steer:.2})
  passLapPoint(a,0,.1)
  Object.assign(a.player,{yaw:-Math.PI+.1,steer:-.1})
  for(let i=1;i<=ring.length;i++)passLapPoint(a,i,i===1?.2:.14)
  const c=session(t,{ringBests:structuredClone(a.ringBests)},true),p=c.player
  const cars=c.world.bodies.len()
  c.accept(lapJob)
  assert.equal(c.ghostPose,null)
  passLapPoint(c,-1,1);passLapPoint(c,0,.1)
  c.elapsed+=.1
  p.x+=1
  c.timeLap(p.x-1,p.z)
  const ghost=c.ghostPose
  assert.ok(Math.abs(ghost.x-(p.x+1))<1e-6)
  assert.ok(Math.abs(ghost.yaw-Math.PI)<1e-6 && Math.abs(ghost.steer-.05)<1e-6)
  assert.ok(Math.abs(c.lap.delta-.05)<1e-6)
  p.x+=2
  c.elapsed+=.02
  c.timeLap(p.x-2,p.z)
  assert.ok(Math.abs(c.lap.delta+.03)<1e-6)
  c.elapsed=c.lap.start+.2+dt/2
  p.x=lapGates[0].x+4.1
  c.timeLap(p.x-.2,p.z)
  assert.ok(Math.abs(c.lap.delta)<1e-6)
  assert.equal(c.lap.frames[7],lapGates[0].x+4)
  assert.equal(c.world.bodies.len(),cars)
  c.elapsed+=c.ringBest.at(-1)
  assert.equal(c.ghostPose,null)
  c.resetCar()
  assert.ok(!c.lap && !c.ghostPose && c.ringBest)
})
test('older ring splits remain the benchmark until a faster lap adds a ghost',t=>{
  const splits=[25,50,75,100]
  const c=session(t,{ringBests:{'0-1':splits}},true)
  c.accept(lapJob)
  passLapPoint(c,-1,1);passLapPoint(c,0,.1)
  for(let i=1;i<=ring.length;i++){
    passLapPoint(c,i,.14)
    if(i===ring.length/4)assert.ok(c.lap.delta>0)
  }
  assert.equal(c.ringBest,splits)
  assert.equal(c.ghostPose,null)
  for(let i=1;i<=ring.length;i++)passLapPoint(c,i,.12)
  assert.ok(c.ringBest.at(-1)<100 && c.ghostPose)
  c.endJob()
  assert.equal(c.ghostPose,null)
})
test('ring timing rejects the wrong direction, the street below, shortcuts and resets',t=>{
  const c=session(t,{},true),p=c.player
  c.accept(lapJob)
  Object.assign(p,lapGates[0],{x:159})
  c.timeLap(161,-400)
  assert.ok(!c.lap)
  Object.assign(p,{x:161,y:.51})
  c.timeLap(159,-400)
  assert.ok(!c.lap)
  for(const invalid of [()=>passLapPoint(c,-4,.1),()=>passLapPoint(c,192,.1),()=>c.resetCar()]){
    passLapPoint(c,-1,1);passLapPoint(c,0,.1)
    assert.ok(c.lap)
    invalid()
    assert.equal(c.objective,lapGates[0])
    assert.ok(!c.lap && !c.reward && !c.ringBest)
  }
})
