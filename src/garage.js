import { Race } from './race.js'
import { cars, spec, paints, parts, price, purchase, events } from './career.js'

const $=id=>document.getElementById(id)
export const money=value=>`${value.toLocaleString('en-US')} CR`
const finishes=['竞速银','锻造金','曜石黑']
const wings=['无尾翼','碳纤尾翼','同色尾翼']
const liveries=['纯色','极地白双线','黑金双线']
// Use the long, level start straight for comparable dry launches with the default aids.
const launches=new Map()
function benchmark(car) {
  const key=[car.id,car.build.wing,...car.build.levels].join('-')
  if(!launches.has(key)) {
    const race=new Race({solo:true,course:4,vehicle:car})
    const input={gas:true,turn:0}
    while(race.player.speed<100/3.6)race.update(input)
    launches.set(key,race.elapsed.toFixed(1))
    race.dispose()
  }
  car.zero=launches.get(key)
}
export function openGarage(view,profile,save,exit) {
  const catalog=$('catalog'),stage=$('showroom')
  let id=profile.selected,angle=-2.36,drag=null,tab=0
  function draw() {
    const build=profile.garage[id],own=!!build,car=spec(id,build),current=spec(profile.selected,profile.garage[profile.selected])
    benchmark(car);benchmark(current)
    const locked=profile.level<car.level
    const buy=own?(profile.selected===id?'当前座驾':'选为座驾'):locked?`完成${events[car.level-1].name}解锁`:`购买 · ${money(car.cost)}`
    const stats=[['hp','马力','hp'],['kg','整备质量','kg'],['top','齿比限速','km/h'],['zero','0–100 km/h','s']]
    function select(key,label,list) {
      return `<label>${label}<select name="${key}">${list.map((v,i)=>`<option ${i===build[key]?'selected':''}>${v}</option>`).join('')}</select></label>`
    }
    const style=own?`<div class="swatches">${paints.map((c,i)=>`<button aria-label="车漆 ${i+1}" data-paint="${i}" style="background:${c}" class="${i===build.color?'chosen':''}"></button>`).join('')}</div>`+
      select('rim','轮毂',finishes)+select('wing','空气动力',wings)+select('livery','涂装',liveries):''
    const tune=own?parts.map((part,i)=>{
      const level=build.levels[i],cost=price(level)
      return `<button class="tune" data-part="${i}" ${!cost||profile.credits<cost?'disabled':''}><span>${part} · ${level}/3</span><b>${cost?'+ '+money(cost):'已满级'}</b></button>`
    }).join(''):''
    catalog.innerHTML=`<div class="balance">已收藏 ${Object.keys(profile.garage).length} / ${cars.length}<b>${money(profile.credits)}</b></div>
      <h3>${car.name}</h3><p>${car.class}　/　${car.drive}</p>
      <div class="stats">${stats.map(([key,label,unit])=>{
        const val=Number(car[key]),delta=+(val-current[key]).toFixed(1)
        const positive=['zero','kg'].includes(key)?delta<0:delta>0
        return `<div>${label} ${delta?`<em class="${positive?'gain':'loss'}">${delta>0?'+':''}${delta}</em>`:''}<strong>${car[key]} <small>${unit}</small></strong></div>`
      }).join('')}</div>
      ${own?`<div class="choice"><button data-tab="0" class="${!tab?'on':''}">外观</button><button data-tab="1" class="${tab?'on':''}">性能升级</button></div><div class="customize">${tab?tune:style}</div>`:'<p>性能差值以当前座驾为基准。购入后可改装。</p>'}
      <button class="confirm" id="buy" ${locked || profile.selected===id || !own&&profile.credits<car.cost?'disabled':''}>${buy}</button>`
    $('models').innerHTML=cars.map((c,i)=>`<button data-model="${i}" class="${id===i?'on':''}"><span>0${i+1}　${profile.garage[i]?'已拥有':profile.level<c.level?'未解锁':money(c.cost)}</span><b>${c.name}</b></button>`).join('')
    view.garage(car,angle)
  }
  function refresh(){save();draw()}
  stage.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    const {model,part,paint,tab:section}=button.dataset
    if(button.id==='leaveGarage')exit()
    if(model!==undefined){id=+model;tab=0;draw()}
    if(section!==undefined){tab=+section;draw()}
    if(paint!==undefined){profile.garage[id].color=+paint;refresh()}
    if((button.id==='buy'||part!==undefined) && purchase(profile,id,part===undefined?undefined:+part))refresh()
  }
  catalog.onchange=e=>{profile.garage[id][e.target.name]=e.target.selectedIndex;refresh()}
  stage.onpointerdown=e=>{
    if(e.target.closest('aside,button'))return
    stage.setPointerCapture(e.pointerId);drag=e.clientX
  }
  stage.onpointermove=e=>{
    if(drag===null)return
    angle+=(e.clientX-drag)*.012;drag=e.clientX;view.garage(null,angle)
  }
  stage.onlostpointercapture=()=>{drag=null}
  draw()
  return ()=>view.garage(null,angle)
}
