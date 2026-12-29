import { blocks, edge, ramp, district, districts, distance, jobs, route } from './city.js'
import { money } from './garage.js'
const $ = (id) => document.getElementById(id)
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
    ctx.fillStyle = b.kind === 'park' ? '#397555' : '#283544'
    ctx.fillRect(x(b.x - 68), y(b.z - 68), 136 * scale, 136 * scale)
    ctx.fillStyle = '#374554'
    for (const house of b.buildings)
      ctx.fillRect(x(house.x - house.w / 2), y(house.z - house.depth / 2), house.w * scale, house.depth * scale)
  }
  if (full) {
    ctx.font = 'bold 28px Microsoft YaHei, sans-serif'
    ctx.fillStyle = '#e2ebff'
    ctx.textAlign = 'center'
    districts.forEach((name, i) =>
      ctx.fillText(name, x(((i % 3) - 1) * 320 + 75), y((Math.floor(i / 3) - 1) * 320 - 68)),
    )
  }
  function dot(car, r, c) {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x(car.x), y(car.z), r, 0, 7)
    ctx.fill()
  }
  dot(ramp, full ? 8 : 6, '#ee83ff')
  for (const car of city.cars) if (car !== city.active) dot(car, full ? 6 : 5, '#81ecff')
  for (const car of city.patrol) {
    dot(car, 12, '#ff415d')
    dot(car, 6, '#e4e6ff')
  }
  if (city.objective) {
    const path = route(p, city.objective)
    ctx.beginPath()
    ctx.moveTo(x(p.x), y(p.z))
    for (const q of path) ctx.lineTo(x(q.x), y(q.z))
    ctx.lineWidth = full ? 9 : 6
    ctx.strokeStyle = '#ffcc42'
    ctx.stroke()
    dot(city.objective, 13, '#ffe27a')
    dot(city.objective, 6, '#54381a')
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
}
export function cityHud(city) {
  const p = city.player,
    job = city.job,
    target = city.objective
  paintMap($('streetMap'), city, false)
  $('area').textContent = district(p) + '  /  ' + (city.active ? p.spec.name : '步行')
  $('getIn').textContent = city.active ? '下车 F' : distance(city.nearest, p) < 3.45 ? '上车 F' : '找车 F'
  $('objective').textContent = job
    ? `${job.name}　${city.step}/${job.points.length}　${Math.ceil(city.deadline - city.elapsed)} s`
    : '自由探索'
  const action = city.fleeing
    ? '先甩开追捕'
    : city.onFootGoal
      ? (job.lines?.[city.step] ?? '步行取信')
      : job && !city.active
        ? '上车继续任务'
        : target
          ? `${district(target)} · ${Math.ceil(distance(target, p))} m`
          : 'M 地图与任务'
  $('direction').textContent = action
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
export function mapPanel(city, profile, panel, resume) {
  const choices = jobs
    .map(
      (j, i) =>
        `<button class="entry" data-job="${i}"><span>${profile.jobs.includes(j.name) ? '✓ ' : ''}${j.name}<small>${j.brief}</small></span><b>+${money(j.prize)}</b></button>`,
    )
    .join('')
  panel(
    '北京街头 · 地图与任务',
    `<div class="city-grid"><div><canvas id="atlas" width="1024" height="1024"></canvas><p>白色箭头是你，蓝点是停放的车，红点是追车，紫点是飞跃坡。${city.job ? '按黄线前往目标。' : '点击地图设置导航。'}</p></div><section><div class="balance">${district(city.player)}<b>${money(profile.credits)}</b></div>${city.job ? `<h3>${city.job.name}</h3><p>${city.job.lines?.[city.step] ?? city.job.brief}</p><button id="cancelJob">放弃任务</button>` : choices}<button class="go">继续探索</button></section></div>`,
    true,
    true,
  )
  const canvas = $('atlas')
  paintMap(canvas, city, true)
  if (city.job)
    $('cancelJob').onclick = () => {
      city.job = null
      resume()
    }
  else {
    canvas.onclick = (e) => {
      const coord = (v) =>
        Math.max(-edge, Math.min(edge, Math.round((v / canvas.clientWidth - 0.5) * 2 * (edge + 32))))
      const x = coord(e.offsetX),
        z = coord(e.offsetY),
        snap = (v) => Math.round(v / 160) * 160
      city.waypoint = Math.abs(snap(x) - x) < Math.abs(snap(z) - z) ? { x: snap(x), z } : { x, z: snap(z) }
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
