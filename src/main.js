import {City,jobs} from './city.js'
import {cityHud,mapPanel} from './cityHud.js'
import {createView} from './view.js'
import {Race} from './race.js'
import {initPhysics,dt} from './physics.js'
import {circuits} from './track.js'
import {events,complete,spec,conditions,recordKey,parts,price,purchase} from './career.js'
import {openProfile} from './profile.js'
import {openGarage,money} from './garage.js'
import {icon} from './icons.js'
import {Engine} from './audio.js'
import {Controller} from './gamepad.js'

const $=id=>document.getElementById(id)
const modal=$('modal'),content=$('content'),engine=new Engine(),keys=new Set()
const options={mode:['单人竞速','计时挑战'],laps:['1 圈','2 圈','3 圈','5 圈'],difficulty:['简单','普通','困难'],
  camera:['追尾视角','远距视角','车头视角','驾驶舱'],manual:['自动','手动'],quality:['流畅','精细'],weather:conditions}
const settings={street:true,cityWeather:1,mode:0,laps:2,difficulty:1,camera:0,sound:1,hint:1,manual:0,steering:1,abs:1,tcs:1,esc:1,weather:0,course:0,quality:1,mirror:0,ghost:1,cycle:0,
  vibration:1,wipers:1,...JSON.parse(localStorage.getItem('solo.settings'))}
function storageError(error) {
  const warning=$('storageError')??document.body.appendChild(document.createElement('output'))
  warning.id='storageError'
  warning.textContent='生涯存档读写失败，请检查浏览器存储权限和剩余空间。'
  console.error(error)
}
const {profile,save:write}=await openProfile().catch(error=>{storageError(error);throw error})
const save=()=>write().catch(storageError)
const activeCar=()=>spec(profile.selected,profile.garage[profile.selected])
const selected=()=>circuits[settings.course]
const best=(id,weather)=>profile.records[recordKey(id,weather)]
const ghostKey=(id,weather)=>`${recordKey(id,weather)}-${profile.selected}`
const physics=initPhysics()
let state='home',race,view,refreshGarage,eventId,config,reward,countdown,lastFrame,accumulator,frameId,shift=0
const dot=(color,r)=>`<circle r="${r}" fill="${color}" stroke="white" stroke-width="1.7"/>`
function locate(node,circuit,distance) {
  const [x,y]=circuit.mapPoint(circuit.track(distance))
  node.setAttribute('cx',x);node.setAttribute('cy',y)
}
function map(c) {
  return `<path d="${c.mapPath}" stroke="#1018278a" stroke-width="7" fill="none"/><path d="${c.mapPath}" stroke="white" stroke-width="3.4" fill="none"/>`
}
function time(seconds) {
  const ms=Math.floor(seconds*1000),pad=(n,w=2)=>String(n).padStart(w,'0')
  return `${pad(Math.floor(ms/60000))}:${pad(Math.floor(ms/1000)%60)}.${pad(ms%1000,3)}`
}
for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
function sync() {
  const street=settings.street,weather=street?settings.cityWeather:settings.weather
  const c=selected(),location=$('locationArt'),vehicle=activeCar(),pb=best(c.id,settings.weather)
  const title=street?'北京街头':c.name
  document.title='Solo Racing · '+title
  $('home').classList.toggle('street',street)
  $('explore').classList.toggle('current',street)
  $('courses').classList.toggle('current',!street)
  $('start').querySelector('strong').textContent=street?'进入城市':'开始比赛'
  document.querySelector('h1').textContent=title
  document.querySelector('.eyebrow').textContent=street?'BEIJING  /  OPEN WORLD':c.title.toUpperCase()
  location.dataset.course=street?'city':c.id
  $('region').textContent=street?'中国':c.region
  $('distance').textContent=street?'自由探索':(c.length/1000).toFixed(2)+' km'
  $('weather').innerHTML=icon(['sun','dusk','moon','rain'][weather])+conditions[weather]+icon('down')
  $('jobCount').textContent=profile.jobs.length+' / '+jobs.length
  $('owned').textContent=Object.keys(profile.garage).length+' / 4'
  $('progress').textContent=profile.level+' / '+events.length
  $('wallet').textContent=money(profile.credits)
  $('vehicle').innerHTML=icon('car')+`<b>${vehicle.name}</b> ${vehicle.hp} hp`+icon('right')
  const diagram=document.querySelector('.record .map')
  diagram.innerHTML=map(c)+dot('#ff1f39',5.5)
  locate(diagram.lastElementChild,c,0)
  for(const name of ['mode','laps','difficulty'])$(name).querySelector('b').textContent=options[name][settings[name]]
  $('difficulty').disabled=!!settings.mode
  if(settings.mode)$('difficulty').querySelector('b').textContent='无对手'
  $('sound').innerHTML=icon(settings.sound?'volume':'mute')
  $('sound').title=$('sound').ariaLabel=settings.sound?'静音':'开启声音'
  const trial=settings.mode && profile.ghosts[ghostKey(c.id,settings.weather)]
  $('best').textContent=(trial?.time||pb)?time(trial?.time??pb):'--:--.---'
  $('best').previousElementSibling.lastChild.textContent=trial?'本车计时最佳':'最佳圈速'
}
sync()
function change(key,index) {
  settings[key]=index
  localStorage.setItem('solo.settings',JSON.stringify(settings))
  if(state==='home')sync()
}
function panel(title,html,closable=true,wide=false) {
  modal.querySelector('h2').textContent=title
  content.innerHTML=html
  modal.classList.toggle('wide',wide)
  $('close').style.display=closable?'':'none'
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function closePanel() {
  if(state==='finished'||state==='loading')return
  if(state==='paused')resume()
  else modal.close()
}
$('close').onclick=closePanel
modal.oncancel=e=>{e.preventDefault();closePanel()}
modal.onclick=e=>{if(e.target===modal&&!modal.matches(':hover'))closePanel()}
for(const [key,title] of Object.entries({mode:'比赛模式',laps:'比赛圈数',difficulty:'对手难度',weather:'天气与时间'})) {
  $(key).onclick=()=>{
    const option=key==='weather'&&settings.street?'cityWeather':key
    panel(title,options[key].map((v,i)=>`<button class="${i===settings[option]?'active':''}">${v}${i===settings[option]?'<span>✓</span>':''}</button>`).join(''))
    Array.from(content.children).forEach((node,i)=>node.onclick=()=>{change(option,i);modal.close()})
  }
}
$('explore').onclick=()=>change('street',true)
$('collection').onclick=()=>$('garage').click()
$('account').onclick=()=>$('career').click()
$('contracts').onclick=()=>launch(undefined,true)
$('courses').onclick=()=>{
  panel('选择赛道',circuits.map(c=>`<button class="entry ${c.id===settings.course?'active':''}"><span>${c.name}<small>${c.description} · ${(c.length/1000).toFixed(2)} km</small></span><svg class="map" viewBox="0 0 195 79">${map(c)}</svg></button>`).join(''),true,true)
  Array.from(content.children).forEach((node,i)=>node.onclick=()=>{
    if(settings.course!==i)settings.weather=circuits[i].weather
    settings.street=false;change('course',i)
    modal.close()
  })
}
$('career').onclick=()=>{
  panel('车手生涯',`<div class="balance">完赛 ${profile.completed}　冠军 ${profile.wins}<b>${money(profile.credits)}</b></div>`+
    events.map((event,id)=>{
      const course=circuits[event.stages?.[profile.round]??event.course]
      const stage=event.stages?`第 ${profile.round+1} 站 · ${profile.points[0]} 分 · `:''
      const earned=id<profile.level
      return `<button class="entry" data-event="${id}" ${id>profile.level?'disabled':''}>
        <span>${event.name}<small>${stage}${course.name} · ${event.laps} 圈</small><small>${event.goal}</small></span>
        <b>${earned?'✓ 已通过':id>profile.level?'未解锁':'+'+money(event.prize)}</b></button>`
    }).join('')+`<p>依次通过挑战可解锁下一站和首次通关奖金。冠军联赛前三名各得 10、7、5 分，后三名各得 3、2、1 分，须独占积分榜首。</p>
    <div class="medals">${profile.medals.map(m=>`<span>${icon('cup')}${m}</span>`).join('')}</div>`,true,true)
  for(const b of content.querySelectorAll('[data-event]'))b.onclick=()=>launch(+b.dataset.event)
}
$('help').onclick=()=>{
  const guides=[['加速 / 刹车','W S','↑ ↓'],['左右转向','A D','← →'],['倒车','X'],['手刹','Space'],['降挡 / 升挡','Q E'],['切换视角','C'],['车身复位','R'],['暂停 / 继续','Esc']]
  if(settings.street)guides.unshift(['上下车','F'],['地图 / 接任务','M'],['改装站 / 车聚互动','G'],['步行 / 奔跑','WASD','Shift'],['环顾','拖动'])
  panel('操作说明',guides.map(([action,...buttons])=>`<div class="line">${action}<span>${buttons.map(key=>`<kbd>${key}</kbd>`).join(' / ')}</span></div>`).join('')+
    `<p>标准手柄 · 左摇杆转向，RT 油门，LT 刹车，A 手刹，B 倒车，LB / RB 降挡 / 升挡，X 切换视角，方向键下复位，Start 暂停或继续。${settings.street?'Y 上下车，左摇杆步行，按住 A 奔跑，右摇杆环顾，View 地图，方向键上互动。':''}菜单用方向键选择，A 确认，B 返回。</p>
    <p>雨天驾驶舱自动刮水，可在设置中关闭雨刷。</p>`+
    '<p>'+(settings.street?'点小地图接任务或导航至车聚、地下改装站。到达后停稳按 G。靠近蓝点按 F 换车。高速行驶或严重碰撞会引来追捕，拉开 130 米并保持 6 秒即可脱身。':'绿线加速，黄线收油，红线刹车。计时挑战完成一圈后，可与同赛道、天气、车型的最佳幽灵车比较。')+'低速按住 X 倒车，W 切回前进挡。触屏长按踏板和方向键。</p>')
}
function preferences() {
  const labels={camera:'驾驶视角',manual:'换挡模式',steering:'转向辅助',hint:'动态行车线',mirror:'常开后视镜',abs:'防抱死 ABS',tcs:'牵引力控制 TCS',esc:'车身稳定 ESC',sound:'比赛音效'}
  labels.wipers='驾驶舱自动雨刷'
  labels.vibration='手柄震动'
  if(state==='paused'&&config.street)delete labels.steering
  if(state==='home'||config.solo)labels.ghost='计时幽灵车'
  if(state==='home'){labels.quality='画面质量';labels.cycle='街头昼夜与天气循环'}
  return `<div class="prefs">${Object.entries(labels).map(([key,label])=>`<label>${label}<select name="${key}">${(options[key]??['关闭','开启']).map((v,i)=>`<option ${settings[key]===i?'selected':''}>${v}</option>`).join('')}</select></label>`).join('')}</div>`
}
content.onchange=e=>change(e.target.name,e.target.selectedIndex)
$('settings').onclick=()=>panel('游戏设置',preferences(),true,true)
$('sound').onclick=()=>change('sound',1-settings.sound)
$('expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
document.onfullscreenchange=()=>{
  $('expand').innerHTML=icon(document.fullscreenElement?'shrink':'expand')
  $('expand').title=$('expand').ariaLabel=document.fullscreenElement?'退出全屏':'全屏'
}
function screen(mode) {
  state=mode
  $('home').hidden=mode!=='home'
  $('game').hidden=mode==='home'
  $('studio').hidden=mode!=='preview'
  $('showroom').hidden=mode!=='garage'
  $('hud').hidden=mode!=='running'
  $('playback').hidden=mode!=='replay'
}
async function load(action,street=false) {
  if(state==='loading')return
  state='loading';modal.close()
  panel('正在载入','<div class="loading"></div>',false)
  try {
    view??=await createView($('view'))
    if(street)await view.prepareCity()
    await physics
    modal.close()
    action()
  } catch(error) {
    home()
    panel('无法载入比赛','<p>请检查 WebGL 2 硬件加速和本地游戏文件。</p>')
    console.error(error)
  }
}
$('garage').onclick=$('vehicle').onclick=()=>load(()=>{
  screen('garage')
  refreshGarage=openGarage(view,profile,save,home)
})
function launch(id,openTasks=false) {
  eventId=id
  const event=events[id]
  if(event) {
    const course=event.stages?.[profile.round]??event.course
    config={...event,course,weather:event.weather??circuits[course].weather}
  } else if(settings.street)config={street:true,weather:settings.cityWeather,openTasks}
  else config={solo:!!settings.mode,laps:parseInt(options.laps[settings.laps]),difficulty:settings.difficulty,course:settings.course,weather:settings.weather}
  start()
}
$('preview').onclick=()=>{
  config={street:true,weather:settings.cityWeather}
  eventId=undefined
  start(true)
}
$('leavePreview').onclick=home
function explore(drive){
  engine.start()
  if(drive)race.interact()
  race.heading=race.player.yaw
  screen('running');draw();beginFrames()
}
$('driveNow').onclick=()=>explore(true)
$('onFoot').onclick=()=>explore(false)
let portrait=false
function preview(){
  $('portrait').textContent=portrait?'人车全景':'车手近景'
  view.render(race,0,settings,false,portrait?'portrait':'wide')
}
$('portrait').onclick=()=>{
  portrait=!portrait
  race.heading=portrait?2.69:.51
  preview()
}
window.addEventListener('resize',()=>{
  if(state==='garage')refreshGarage()
  if(state==='preview')preview()
})
function start(showPreview=false) {
  if(!showPreview)engine.start()
  load(()=>{
    race?.dispose()
    const session={...config,vehicle:activeCar(),aids:settings}
    if(config.solo && eventId===undefined){
      session.trial=true
      session.ghost=profile.ghosts[ghostKey(config.course,config.weather)]
    }
    race=config.street?new City({...session,sectionBest:profile.sectionBest}):new Race(session)
    view.setGrid(race,!!settings.quality)
    $('hud').classList.toggle('city',!!config.street)
    $('hud').classList.remove('walking')
    document.querySelector('[data-key="KeyW"]').textContent='油门'
    document.querySelector('[data-key="KeyS"]').textContent='刹车'
    if(config.street){
      countdown=accumulator=0
      if(showPreview){
        race.interact();race.transition=null;portrait=false;race.heading=.51
        screen('preview');preview();return
      }
      screen('running');draw();beginFrames()
      if(config.openTasks){config.openTasks=false;openMap()}
      return
    }
    const label=events[eventId]?.name??'计时挑战'
    $('radar').innerHTML=map(race.circuit)+race.others.map(()=>dot('#1b314d',3.5)).join('')+dot('#ff1634',5.4)
    $('position').innerHTML=config.solo?label:`名次 <b></b> / ${race.cars.length}`
    $('lap').innerHTML=`圈数 <b></b> / ${race.laps}`
    $('signals').innerHTML='<i></i>'.repeat(5)
    countdown=3/dt;accumulator=0
    screen('running');draw();beginFrames()
  },config.street)
}
function home() {
  clearInputs()
  if(race){race.dispose();race=null}
  if(engine.ctx)engine.stop()
  modal.close();screen('home');sync()
}
function results() {
  state='finished'
  const result=config.solo?'计时挑战':`第 ${race.place} 名 / ${race.cars.length}`
  const laps=race.times.map((t,i)=>`<div class="line"><span>第 ${i+1} 圈　<b>${time(t)}</b><small>${race.sectors.slice(i*3,i*3+3).map((s,j)=>`S${j+1}　${s.time.toFixed(3)}`).join('　')}</small></span></div>`).join('')
  panel('比赛结束',`<div class="balance">${result}<b>${time(race.elapsed)}</b></div><div class="balance">${reward.result}<b>+${money(reward.amount)}</b></div>
    ${reward.earned.length?`<p>新成就　${reward.earned.join(' · ')}</p>`:''}${laps}
    <button class="go">${eventId===undefined?'再跑一次':'返回生涯'}</button><button id="watch">观看回放</button><button id="exit">返回主菜单</button>`,false,true)
  content.querySelector('.go').onclick=eventId===undefined?()=>start():()=>{home();$('career').click()}
  $('watch').onclick=watch
  $('exit').onclick=home
}
function clearInputs(){keys.clear();shift=0}
function suspend() {
  state='paused';cancelAnimationFrame(frameId);clearInputs();engine.stop()
}
function openMap(){
  if(state!=='running'||!config.street)return
  suspend();mapPanel(race,profile,panel,resume)
}
function streetAction(){
  if(race.atMeet){race.accept(jobs.findIndex(j=>j.duel));return}
  if(!race.atShop)return
  suspend()
  const car=race.active
  function workshop(){
    const upgrades=car===race.cars[0]?parts.map((name,i)=>{
      const level=car.spec.build.levels[i],cost=price(level)
      return `<button data-part="${i}" ${!cost||cost>profile.credits?'disabled':''}>${name} · ${level}/3<b>${cost?money(cost):'已满级'}</b></button>`
    }).join(''):'<p>街头借用的车仅可维修。驾驶自己的座驾到店可升级性能。</p>'
    panel('地下改装站',`<div class="balance">${car.spec.name}<b>${money(profile.credits)}</b></div>${upgrades}
      <button id="repair" ${!car.damage?'disabled':''}>维修车身 · 损伤 ${Math.round(car.damage*100)}%<b>免费</b></button><button class="go">驶离工位</button>`)
    $('repair').onclick=()=>{car.damage=0;workshop()}
    for(const b of content.querySelectorAll('[data-part]'))b.onclick=()=>{
      if(purchase(profile,profile.selected,+b.dataset.part)){
        car.spec=activeCar();save();workshop()
      }
    }
    content.querySelector('.go').onclick=resume
  }
  workshop()
}
function pause() {
  if(state!=='running')return
  suspend()
  panel(config.street?'探索暂停':'比赛暂停',preferences()+'<button class="go">继续</button><button id="recover">复位</button><button id="restart">重新开始</button><button id="exit">返回主菜单</button>',true,true)
  $('recover').hidden=!!countdown
  $('recover').onclick=()=>{race.resetCar();resume()}
  content.querySelector('.go').onclick=resume
  $('restart').onclick=()=>start();$('exit').onclick=home
}
function resume() {
  modal.close();engine.start()
  race.aids={...settings}
  state='running';beginFrames()
}
function beginFrames(){lastFrame=performance.now();frameId=requestAnimationFrame(frame)}
function camera(){change('camera',(settings.camera+1)%options.camera.length)}
$('camera').onclick=camera
$('pause').onclick=pause
$('openMap').onclick=openMap
$('getIn').onclick=()=>race.interact()
$('streetAction').onclick=streetAction
let pointer
$('view').onpointerdown=e=>{
  if(!['running','preview'].includes(state)||!config.street)return
  pointer=e.clientX;$('view').setPointerCapture(e.pointerId)
}
$('view').onpointermove=e=>{
  if(pointer===undefined||!['running','preview'].includes(state))return
  const delta=(e.clientX-pointer)*.009
  if(race.active)race.look+=delta
  else race.heading+=delta
  if(state==='preview')preview()
  pointer=e.clientX
}
$('view').onlostpointercapture=()=>{pointer=undefined;if(race&&config.street)race.look=0}
$('start').onclick=()=>launch()
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
function press(code) {
  keys.add(code)
  action(code)
}
function action(code){
  if(config.street&&code==='KeyM'){openMap();return}
  if(config.street&&code==='KeyG'){streetAction();return}
  if(config.street&&code==='KeyF')race.interact()
  if(code==='KeyC')camera()
  if(code==='KeyR'&&!countdown)race.resetCar()
  if(code==='KeyE'||code==='KeyQ')shift=code==='KeyE'?1:-1
}
window.addEventListener('keydown',e=>{
  if(modal.open){if(e.code==='KeyM'&&!e.repeat&&$('atlas'))resume();return}
  if(e.code==='Escape') {
    if(state==='running'){e.preventDefault();pause()}
    else if(state==='garage'||state==='preview')home()
    else if(state==='replay')$('playExit').click()
    return
  }
  if(state==='home'&&e.code==='Enter'&&document.activeElement===document.body)launch()
  if(state==='preview'&&e.code==='KeyF'){explore(true);return}
  if(state!=='running')return
  if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault()
  if(!e.repeat)press(e.code)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
for(const b of document.querySelectorAll('[data-key]')) {
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(b.dataset.key)}
  b.onlostpointercapture=()=>keys.delete(b.dataset.key)
}
const pressed=(a,b)=>keys.has(a)||keys.has(b)
let padInput,controller
const actions={2:'KeyC',3:'KeyF',4:'KeyQ',5:'KeyE',8:'KeyM',12:'KeyG',13:'KeyR'}
function menuInput(button){
  if(button===1 || state==='paused'&&(button===9 || button===8&&$('atlas'))){
    if(modal.open)closePanel()
    else if(state==='garage'||state==='preview')home()
    else if(state==='replay')$('playExit').click()
    return
  }
  const root=modal.open?content:state==='home'?$('home'):$('game')
  const items=[...root.querySelectorAll('button:enabled,select')].filter(el=>el.getClientRects().length)
  const i=items.indexOf(document.activeElement),item=items[i]
  function focus(el){
    el.focus()
    el.classList.add('pad-focus')
    el.addEventListener('blur',()=>el.classList.remove('pad-focus'),{once:true})
  }
  if(button===0){
    if(item)item.click()
    else if(state==='home'&&!modal.open)launch()
    else if(items.length)focus(items[0])
  }else if(button>=12 && items.length){
    const step=button===12||button===14?-1:1
    if(item?.tagName==='SELECT'&&button>=14){
      item.selectedIndex=(item.selectedIndex+step+item.length)%item.length
      change(item.name,item.selectedIndex)
    }else focus(items[i<0?0:(i+step+items.length)%items.length])
  }
}
function pollPad(now){
  const pad=navigator.getGamepads()[controller.index]
  if(!pad){controller=padInput=null;return}
  padInput=controller.read(pad,!!race&&!race.active&&config.street)
  if(document.hasFocus()){
    const previous=state
    for(const button of padInput.pressed){
      if(state==='running'){
        if(button===9)pause()
        else if(actions[button])action(actions[button])
      }else if(state!=='loading')menuInput(button)
      if(previous!==state)break
    }
    if(settings.vibration && state==='running' && race.player!==race.walker)
      controller.vibrate(pad.vibrationActuator,race,now)
  }
  requestAnimationFrame(pollPad)
}
window.addEventListener('gamepadconnected',({gamepad})=>{
  if(gamepad.mapping!=='standard'||controller)return
  controller=new Controller()
  controller.index=gamepad.index
  requestAnimationFrame(pollPad)
})
function draw() {
  const p=race.player,c=race.circuit,elapsed=race.elapsed
  view.render(race,settings.camera,settings)
  engine.update(race,settings.sound,settings.camera===3)
  $('hud').classList.toggle('mirror',!!settings.mirror||settings.camera===3)
  $('hud').classList.toggle('manual',!!settings.manual)
  $('flash').style.opacity=race.impact
  if(config.street){
    cityHud(race)
    if(race.active)instruments(p)
    return
  }
  $('signals').hidden=elapsed>.8
  if(elapsed<=.8)for(const [i,light] of Array.from($('signals').children).entries())light.className=!countdown?'green':countdown<=(3-i*.5)/dt?'red':''
  $('count').textContent=countdown?Math.ceil(countdown*dt):elapsed<.8?'GO!':''
  if(!config.solo)$('position').firstElementChild.textContent=race.place
  $('lap').firstElementChild.textContent=Math.min(race.times.length+1,race.laps)
  $('clock').textContent=time(race.finished?race.times.at(-1):elapsed-race.lapStart)
  const pb=best(c.id,race.weather),gap=race.gap
  $('previous').textContent=race.times.length?'上一圈  '+time(race.times.at(-1)):pb?'最佳  '+time(pb):''
  const delta=race.trial?.delta
  $('gap').textContent=gap?`${gap.ahead?'领先':'落后'} ${gap.time.toFixed(2)} s`:
    race.trial&&settings.ghost?(delta==null?'记录本车轨迹':`幽灵车 · ${delta<=0?'领先':'落后'} ${Math.abs(delta).toFixed(2)} s`):''
  $('sectors').textContent=race.sectors.slice(-3).map((s,i)=>`S${(Math.max(0,race.sectors.length-3)+i)%3+1}  ${s.time.toFixed(3)}`).join('   ')
  instruments(p)
  $('hint').textContent=Math.abs(p.angle)>1.7?'逆向行驶 · R 复位':settings.hint&&p.speed>c.targetSpeed(p.distance,10.4*race.grip)?'减速入弯':''
  race.cars.forEach(car=>{
    const marker=$('radar').children[car.id===0?race.cars.length+1:car.id+1]
    if(car.retired)marker.style.display='none'
    else locate(marker,c,car.distance)
  })
}
function instruments(p) {
  const rev=p.rpm/p.spec.redline
  $('gear').textContent=p.gear<0?'R':p.gear
  $('speed').textContent=Math.round(p.speed*3.6)
  $('aids').textContent=[settings.manual?'MT':'AT',p.abs?'ABS':'',p.tcs?'TCS':'',p.esc?'ESC':'',p.damage>.02?'损伤 '+Math.round(p.damage*100)+'%':'',p.grounded===0?'腾空':''].filter(Boolean).join('  ')
  $('rpm').style.width=(rev*100)+'%';$('rpm').style.background=rev>.92?'#ff223b':'white'
}
function frame(now) {
  accumulator+=Math.min((now-lastFrame)/1000,.2);lastFrame=now
  const input={run:pressed('ShiftLeft','ShiftRight')||padInput?.run,gas:pressed('KeyW','ArrowUp')||padInput?.gas,
    brake:pressed('KeyS','ArrowDown')||padInput?.brake,slide:keys.has('Space')||padInput?.slide,reverse:keys.has('KeyX')||padInput?.reverse,
    turn:Number(pressed('KeyD','ArrowRight'))-Number(pressed('KeyA','ArrowLeft'))||padInput?.turn||0,look:padInput?.look,shift}
  if(config.street&&race.active&&pointer===undefined)race.look=(input.look||0)*Math.PI
  const laps=race.times?.length
  while(accumulator>=dt) {
    if(countdown>0)countdown--
    else {race.update(input);shift=input.shift=0}
    accumulator-=dt
  }
  if(config.street&&race.sectionBest>profile.sectionBest){
    profile.sectionBest=race.sectionBest
    save()
  }
  if(config.street&&race.reward){
    const job=race.reward
    profile.credits+=job.prize
    if(!profile.jobs.includes(job.name))profile.jobs.push(job.name)
    race.reward=null;save()
  }
  if(!config.street&&laps<race.times.length) {
    const key=recordKey(race.circuit.id,race.weather),lap=race.times.at(-1)
    const improved=!profile.records[key]||lap<profile.records[key]
    if(improved)profile.records[key]=lap
    const id=ghostKey(race.circuit.id,race.weather)
    const faster=race.trial && race.trial.best!==profile.ghosts[id]
    if(faster)profile.ghosts[id]=race.trial.best
    if(improved||faster)save()
  }
  draw()
  if(race.finished){
    clearInputs();engine.stop()
    reward=complete(profile,race,eventId);save();results()
  }else frameId=requestAnimationFrame(frame)
}
function watch() {
  modal.close();screen('replay')
  const replay=race.replay,seek=$('seek'),modes=['赛道机位','俯视跟拍','追尾视角','远距视角','车头视角','驾驶舱']
  let t=0,prev=performance.now(),playing=true,rate=1,mode=0
  seek.max=replay.duration
  function show(){
    replay.seek(t);seek.value=t
    $('playTime').textContent=time(t)
    $('playCam').textContent=modes[mode]
    $('playToggle').textContent=playing?'暂停':'播放'
    view.render(replay,(mode+4)%6,settings,true)
  }
  function tick(now){
    if(playing) {
      t=Math.min(t+(now-prev)*.001*rate,replay.duration)
      if(t===replay.duration)playing=false
      show()
    }
    prev=now;frameId=requestAnimationFrame(tick)
  }
  seek.oninput=()=>{t=+seek.value;show()}
  $('playCam').onclick=()=>{mode=(mode+1)%6;show()}
  $('playRate').textContent='1×'
  $('playRate').onclick=()=>{rate=rate===2?.5:rate*2;$('playRate').textContent=rate+'×'}
  $('playToggle').onclick=()=>{if(t===replay.duration)t=0;playing=!playing;show()}
  $('playExit').onclick=()=>{cancelAnimationFrame(frameId);$('playback').hidden=true;results()}
  frameId=requestAnimationFrame(tick)
}
