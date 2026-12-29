import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from './src/race.js'
import { circuits } from './src/track.js'
import { initPhysics,dt,torque } from './src/physics.js'
import { spec,factory,newProfile,events,purchase,complete } from './src/career.js'
import { City,jobs,route,signal,ramp,blocks } from './src/city.js'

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
