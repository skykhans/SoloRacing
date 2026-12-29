import { blocks, edge, ramp, district, districts, distance, jobs, navigation } from './city.js'
import { ring, entrances, meet, workshop, inGarage, inTunnel, ringIndex, speedGates, sectionLength, lapGates, bendStarts } from './roads.js'
import { money } from './garage.js'
import { conditions, time } from './career.js'
const $ = (id) => document.getElementById(id)
const pink='#ff91ca'
const places=[[workshop,'地下改装站','#36ecba'],[meet,'天桥车聚','#ff935a'],[ring[entrances[0]],'高架北口','#82afff'],[ring[entrances[1]],'高架南口','#82afff'],
  [speedGates[0],'测速北门',pink],[speedGates[1],'测速南门',pink]]
const area=p=>inGarage(p)?'地下改装站':inTunnel(p)?'东环隧道':p.y>3?'内环高架':district(p)
function paintMap(canvas, city, full) {
  const ctx = canvas.getContext('2d'),
    p = city.player,
    size = canvas.width
  const radius = full ? edge + 32 : city.active ? 185 : 68
  const scale = size / (radius * 2),
    cx = full ? 0 : p.x,
    cz = full ? 0 : p.z
  const x = (v) => size / 2 + (v - cx) * scale,
    y = (v) => size / 2 + (v - cz) * scale
  ctx.fillStyle = '#142331'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = '#728394'
  ctx.fillRect(x(-edge - 18), y(-edge - 18), (edge * 2 + 36) * scale, (edge * 2 + 36) * scale)
  for (const b of blocks) {
    if(!full&&(Math.abs(b.x-p.x)>radius+70||Math.abs(b.z-p.z)>radius+70))continue
    ctx.fillStyle = b.kind === 'park' ? '#397555' : '#283544'
    ctx.fillRect(x(b.x - 68), y(b.z - 68), 136 * scale, 136 * scale)
    ctx.fillStyle = '#374554'
    for (const house of b.buildings)
      ctx.fillRect(x(house.x - house.w / 2), y(house.z - house.depth / 2), house.w * scale, house.depth * scale)
  }
  ctx.beginPath()
  for(let i=0;i<ring.length;i+=4)ctx.lineTo(x(ring[i].x),y(ring[i].z))
  ctx.closePath()
  ctx.strokeStyle='#5982bc'
  ctx.lineWidth=16*scale
  ctx.stroke()
  ctx.beginPath()
  for(const gate of speedGates)ctx.lineTo(x(gate.x),y(gate.z))
  ctx.lineWidth=7*scale
  ctx.strokeStyle=pink
  ctx.stroke()
  if (full) {
    ctx.font = 'bold 28px Microsoft YaHei, sans-serif'
    ctx.fillStyle = '#e2ebff'
    ctx.textAlign = 'center'
    const columns=[-300,120,510]
    districts.forEach((name, i) =>
      ctx.fillText(name, x(columns[i%3]), y((Math.floor(i / 3) - 1) * 320 - 68)),
    )
  }
  function dot(car, r, c) {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x(car.x), y(car.z), r, 0, 7)
    ctx.fill()
  }
  dot(ramp, full ? 8 : 6, '#ee83ff')
  for (const car of city.cars) if (car !== city.active && (car!==city.secret || inGarage(p))) dot(car, full ? 6 : 5, '#81ecff')
  for(const [spot,name,color] of places){
    dot(spot,full?12:8,color)
    if(full)ctx.fillText(name,x(spot.x)+(speedGates.includes(spot)?82:0),y(spot.z)-18)
  }
  if(city.rival)dot(city.rival,10,'#ff8b36')
  for (const car of city.patrol) {
    dot(car, 12, '#ff415d')
    dot(car, 6, '#e4e6ff')
  }
  if(city.job?.lap){
    for(const [i,gate] of lapGates.entries()){
      dot(gate,full?12:8,i&&i<city.step?'#46e7be':'#ffffff')
      if(full)ctx.fillText(i?`S${i}`:'起终点',x(gate.x)-gate.dz*42,y(gate.z)-24)
    }
  }
  const guide=city.objective&&navigation(p,city.objective,city.lap?.index)
  if (guide) {
    ctx.beginPath()
    ctx.moveTo(x(p.x), y(p.z))
    for (const q of guide.path) ctx.lineTo(x(q.x), y(q.z))
    ctx.lineWidth = full ? 9 : 6
    ctx.strokeStyle = '#ffcc42'
    ctx.stroke()
    dot(city.objective, 13, '#ffe27a')
    dot(city.objective, 6, '#54381a')
  }
  const ghost=city.aids.ghost && city.ghostPose
  if(ghost){
    dot(ghost,11,'#081328')
    dot(ghost,8,'#65efff')
  }
  ctx.save()
  ctx.translate(x(p.x), y(p.z))
  ctx.rotate(city.active ? p.yaw : city.heading)
  ctx.beginPath()
  ctx.moveTo(18, 0)
  ctx.lineTo(-13, -12)
  ctx.lineTo(-7, 0)
  ctx.lineTo(-13, 12)
  ctx.closePath()
  ctx.lineWidth = 4
  ctx.strokeStyle = '#081328'
  ctx.stroke()
  ctx.fillStyle = 'white'
  ctx.fill()
  ctx.restore()
  return guide
}
export function cityHud(city) {
  const p = city.player,
    job = city.job,
    target = city.objective
  const guide=paintMap($('streetMap'), city, false)
  $('area').textContent = area(p) + '  /  ' + (city.active ? p.spec.name : '步行')
  $('streetAction').hidden=!(city.atShop||city.atMeet)
  $('streetAction').textContent=city.atShop?'改装站 G':'发起约战 G'
  $('getIn').textContent = city.active ? '下车 F' : distance(city.nearest, p) < 3.45 ? '上车 F' : '找车 F'
  $('objective').textContent = job?.lap
    ? city.lap?`内环 S${city.step} / 4　${time(city.elapsed-city.lap.start)}`:'内环计时赛 · 等待起跑'
    : job
    ? `${job.name}　${city.step}/${job.points.length}　${Math.ceil(city.deadline - city.elapsed)} s`
    : '自由探索'
  let direction='M 地图与任务'
  if(city.fleeing)direction='先甩开追捕'
  else if(city.onFootGoal)direction=job.lines?.[city.step]??'步行取信'
  else if(job&&!city.active)direction='上车继续任务'
  else if(job?.lap){
    const delta=city.lap?.delta
    if(city.lap){
      const bend=ring[bendStarts[city.step-1]]
      const meters=Math.ceil((bend.x-p.x)*bend.dx+(bend.z-p.z)*bend.dz)
      direction=meters>0?`前方右弯 · ${meters} m`:`${city.step===4?'终点':'计时点'} · ${guide.meters} m`
    }else direction=`${guide.turn||'向东过起跑线'} · ${guide.meters} m`
    if(delta!=null)direction+=Math.abs(delta)<.005?' · 持平':` · ${delta<0?'领先':'落后'} ${Math.abs(delta).toFixed(2)} s`
    else if(city.ringBest)direction+=` · 最佳 ${time(city.ringBest.at(-1))}`
  }
  else if(job?.drift&&distance(p,meet)<54)direction=`漂移 ${Math.floor(city.score)} / ${job.drift} · 30 km/h 以上`
  else if(city.rival)direction=`终点 ${guide.meters} m · ${p.x>=city.rival.x?'领先':'落后'} ${Math.round(Math.abs(p.x-city.rival.x))} m`
  else if(target){
    const label=places.find(([q])=>q===target)?.[1]||area(target)
    direction=`${guide.turn||label} · 剩余 ${guide.meters} m`
  }
  $('direction').textContent=direction
  const run=city.section
  $('sectionSpeed').textContent=run?
    `${run.until?(run.record?'区间新纪录':'区间完成'):`区间 ${Math.ceil(run.remaining)} m`} · 均速 ${run.average.toFixed(1)} km/h`:''
  $('pursuit').textContent = city.wanted
    ? '★'.repeat(city.wanted) +
      '  ' +
      (city.capture > 0.05
        ? `即将截停 ${Math.ceil(4 - city.capture)} s`
        : city.escape > 0
          ? `脱离追捕 ${Math.ceil(6 - city.escape)} s`
          : '追捕中 · 拉开 130 m 保持 6 秒')
    : ''
  $('notice').textContent = city.elapsed < city.noticeUntil ? city.notice : ''
  if ($('hud').classList.contains('walking') === !!city.active) {
    $('hud').classList.toggle('walking', !city.active)
    document.querySelector('[data-key="KeyW"]').textContent = city.active ? '油门' : '向前'
    document.querySelector('[data-key="KeyS"]').textContent = city.active ? '刹车' : '后退'
  }
}
function lapTable(city){
  if(!city.active)return '<p>上车后查看对应车型的圈速。</p>'
  const best=city.ringBest,last=city.lastLap?.key===city.ringKey?city.lastLap.splits:null
  const current=last??city.lap?.splits
  const sector=(splits,i)=>splits?.[i]==null?'—':time(splits[i]-(splits[i-1]??0))
  const ghost=city.ringBests[city.ringKey]?.frames?'青色圆点代表最佳圈幽灵车。':'刷新本车纪录后生成幽灵车。'
  return `<p>${city.active.spec.name} · ${city.aids.cycle?'循环天气':conditions[city.weather]} · 每圈 +${money(city.job.prize)}<br>${city.aids.ghost?ghost:'幽灵车已隐藏，可在暂停菜单开启。'}</p>
    <table class="lap-times"><thead><tr><th>分段</th><th>${last?'上一圈':'本圈'}</th><th>最佳圈</th></tr></thead>
    <tbody>${lapGates.map((_,i)=>`<tr><td>S${i+1}</td><td>${sector(current,i)}</td><td>${sector(best,i)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>全圈</td><td>${last?time(last.at(-1)):'—'}</td><td>${best?time(best.at(-1)):'—'}</td></tr></tfoot></table>`
}
export function mapPanel(city, profile, panel, resume) {
  const choices = [...jobs.entries()].sort(([,a],[,b])=>Number(!!b.lap)-Number(!!a.lap))
    .map(
      ([i,j]) =>
        `<button class="entry" data-job="${i}"><span>${profile.jobs.includes(j.name) ? '✓ ' : ''}${j.name}<small>${j.brief}</small>${j.lap&&city.ringBest?`<small>本车最佳 ${time(city.ringBest.at(-1))}</small>`:''}</span><b>+${money(j.prize)}${j.lap?' / 圈':''}</b></button>`,
    )
    .join('')
  panel(
    '北京街头 · 地图与任务',
    `<div class="city-grid"><div><canvas id="atlas" width="1024" height="1024"></canvas><p>蓝线为高架，紫点为飞跃坡。${city.job ? '按黄线前往目标。' : '点击地图或下方地点导航。'}</p>
    <p>粉线 · ${sectionLength} m 双向测速，连续过两门。${city.sectionBest?`最佳 ${city.sectionBest.toFixed(1)} km/h`:'暂无纪录'}</p>
    ${city.job?'':`<div class="places">${places.map(([,name,color],i)=>`<button data-place="${i}" style="color:${color}">${name}</button>`).join('')}</div>`}</div>
    <section><div class="balance">${area(city.player)}<b>${money(profile.credits)}</b></div>
    ${city.job ? `<h3>${city.job.name}</h3><p>${city.job.lines?.[city.step] ?? city.job.brief}</p>
    ${city.job.lap?lapTable(city):''}<button id="cancelJob">${city.job.lap?'结束计时赛':'放弃任务'}</button>` : `<div class="jobs">${choices}</div>`}
    <button class="go">${city.job?.lap?'继续计时赛':'继续探索'}</button></section></div>`,
    true,
    true,
  )
  const canvas = $('atlas')
  paintMap(canvas, city, true)
  if (city.job)
    $('cancelJob').onclick = () => {
      city.endJob()
      resume()
    }
  else {
    for(const button of document.querySelectorAll('[data-place]'))button.onclick=()=>{
      city.waypoint=places[button.dataset.place][0]
      resume()
    }
    canvas.onclick = (e) => {
      const coord = (v) =>
        Math.max(-edge, Math.min(edge, Math.round((v / canvas.clientWidth - 0.5) * 2 * (edge + 32))))
      const x = coord(e.offsetX),
        z = coord(e.offsetY),
        snap = (v) => Math.round(v / 160) * 160
      const place=places.find(([spot])=>distance(spot,{x,z})<45)
      const bridge=ring[ringIndex({x,z})]
      city.waypoint = place?place[0]:distance(bridge,{x,z})<16?bridge:
        Math.abs(snap(x) - x) < Math.abs(snap(z) - z) ? { x: snap(x), z } : { x, z: snap(z) }
      resume()
    }
    for (const el of document.querySelectorAll('[data-job]'))
      el.onclick = () => {
        city.accept(+el.dataset.job)
        resume()
      }
  }
  document.querySelector('#content .go').onclick = resume
}
