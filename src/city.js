import RAPIER from '@dimforge/rapier3d-compat'
import { attachCar, vehicleState, drive, dt, rotation, syncCar, impact } from './physics.js'
import { clamp, wrap } from './track.js'
import { spec, factory } from './career.js'

export const edge = 640
export const streets = Array.from({ length: 9 }, (_, i) => i * 160 - edge)
export const ramp = { x: -240, z: -635, length: 20, width: 6, rise: 3.6 }
export const signalPoles = []
for (const x of streets)
  for (const z of streets)
    for (const horizontal of [false, true])
      for (const dir of [-1, 1]) {
        const px = x + dir * (horizontal ? 13 : -11.5),
          pz = z + dir * (horizontal ? 11.5 : 13)
        signalPoles.push({ x, z, horizontal, dir, px, pz })
      }
export const streetSigns = []
for (const [i, z] of streets.entries())
  for (const x of streets.slice(1, -1))
    for (const sign of [-1, 1]) {
      streetSigns.push({ a: x - sign * 17, lane: z + sign * 11.7, sign, z, i })
    }
export function signal(x, z, time, horizontal) {
  const phase = (time + ((x + z) / 160) * 2 + (horizontal ? 0 : 12) + 48) % 24
  return phase < 9 ? 'green' : phase < 11 ? 'amber' : 'red'
}
const point = (x, z) => ({ x, z })
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const districts = ['西城里', '鼓楼坊', '北苑', '什刹园', '东华街', '国贸', '南城站', '天桥', '双井']
export const district = (p) =>
  districts[(p.x < -160 ? 0 : p.x > 160 ? 2 : 1) + (p.z < -160 ? 0 : p.z > 160 ? 6 : 3)]
export const jobs = [
  {
    name: '国贸急送',
    brief: '把样片送到国贸路口，途经东华街。',
    limit: 65,
    prize: 1800,
    points: [point(0, 4), point(310, 4)],
  },
  {
    name: '穿街走巷',
    brief: '驾车依次通过五处街头检查点。',
    limit: 105,
    prize: 3200,
    points: [point(-160, -160), point(-320, -160), point(-320, -320), point(160, -320), point(160, 0)],
  },
  {
    name: '鼓楼来信',
    brief: '去鼓楼坊，下车步行到红墙边取信，再送到天桥。',
    limit: 155,
    prize: 3800,
    walks: [1],
    points: [point(0, -320), point(37, -335), point(0, 320)],
  },
  {
    name: '午夜脱身',
    brief: '摆脱两辆追车，再到南城站会合。',
    limit: 110,
    prize: 4800,
    escape: true,
    points: [point(-320, 320)],
  },
  {
    name: '失踪的底片',
    brief: '去北苑取底片，甩开尾随者，把照片交给书店老板。',
    points: [point(320, -480), point(353, -495), point(160, -160), point(-160, 0), point(-197, 15)],
    lines: [
      '老秦说，底片藏在北苑路边。',
      '下车，到北侧人行道找底片。',
      '有人跟上来了，甩开他们再往南走。',
      '书店在建国路西段，去找老秦。',
      '步行到书店门口交出底片。',
    ],
    walks: [1, 4],
    chase: 2,
    limit: 245,
    prize: 7600,
  },
  {
    name: '北环飞跃',
    brief: '从西向东冲上北环坡道，四轮离地后平稳落地。',
    points: [point(-480, -635), point(-240, -635), point(-145, -635), point(160, -635)],
    lines: [
      '去北环西侧集合，车头朝东。',
      '沿右侧车道加速上坡。',
      '飞出坡顶，四轮着地后驶过标记。',
      '摄影师拍到了！去东边的终点。',
    ],
    jump: 2,
    limit: 165,
    prize: 5600,
  },
  {
    name: '末班车之前',
    brief: '到南城站接应记者，步行取录音，再开车绕行西城。',
    points: [
      point(-320, 480),
      point(-285, 495),
      point(-480, 320),
      point(-480, 0),
      point(0, -160),
      point(320, -160),
    ],
    lines: [
      '记者在南城站等你。',
      '步行去南侧路灯旁取录音。',
      '带着录音开往西城。',
      '有人设卡，从西侧绕行。',
      '甩开追车后去东华街。',
      '前往国贸交稿。',
    ],
    walks: [1],
    chase: 3,
    limit: 255,
    prize: 8400,
  },
]
export const blocks = []
for (let i = -1; i < 7; i++)
  for (let j = -1; j < 7; j++) {
    const x = streets[i + 1] + 80,
      z = streets[j + 1] + 80
    const park = (i === 1 && j === 2) || (i === 4 && j === 4)
    const old = (j < 2 && i < 4) || i === 0
    const kind = park ? 'park' : old ? 'court' : i > 3 && j < 4 ? 'tower' : 'shops'
    const buildings = []
    if (!park)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const n = (i * 11 + j * 7 + 2 * a + b + 25) % 7
          const h = old ? 6 + n * 0.6 : kind === 'tower' ? 44 + n * 12 : 11 + n * 4
          buildings.push({ x: x + a * 34, z: z + b * 34, h, w: old ? 55 : 52, depth: old ? 55 : 52, kind, n })
        }
    blocks.push({ x, z, kind, buildings })
  }
const nearestStreet = (x) => clamp(Math.round(x / 160) * 160, -edge, edge)
function entrances(p) {
  const x = nearestStreet(p.x),
    z = nearestStreet(p.z)
  const alongX = Math.abs(p.x - x) > Math.abs(p.z - z)
  const next = alongX ? point(x + Math.sign(p.x - x) * 160, z) : point(x, z + Math.sign(p.z - z) * 160)
  return [point(x, z), next].filter((n) => Math.max(Math.abs(n.x), Math.abs(n.z)) <= edge)
}
// Connect both ends of the current street to the target's street, then take the shortest route.
export function route(a, b) {
  if (
    (Math.abs(a.x - b.x) < 14 && Math.abs(a.x - nearestStreet(a.x)) < 14) ||
    (Math.abs(a.z - b.z) < 14 && Math.abs(a.z - nearestStreet(a.z)) < 14) ||
    distance(a, b) < 24
  )
    return [b]
  let best = Infinity,
    points
  for (const s of entrances(a))
    for (const t of entrances(b)) {
      const cost = distance(a, s) + Math.abs(t.x - s.x) + Math.abs(t.z - s.z) + distance(t, b)
      if (cost >= best) continue
      best = cost
      const corner = Math.abs(s.x - a.x) > Math.abs(s.z - a.z) ? point(s.x, t.z) : point(t.x, s.z)
      points = [s, corner, t].filter((p, i, path) => distance(a, p) > 9 && (!i || distance(path[i - 1], p) > 1))
    }
  return [...points, b]
}
function moveBody(actor, x, z, yaw) {
  actor.body.setTranslation({ x, y: actor.spec ? 0.51 : 0.9, z }, true)
  actor.body.setRotation(rotation(yaw), true)
  actor.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  actor.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  Object.assign(actor, { x, z, yaw, speed: 0 })
}
function agent(world, x, z, yaw) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, 0.6, z)
      .setRotation(rotation(yaw))
      .enabledTranslations(true, false, true)
      .enabledRotations(false, true, false)
      .setCanSleep(false),
  )
  world.createCollider(RAPIER.ColliderDesc.roundCuboid(1.91, 0.4, 0.78, 0.19).setMass(1480), body)
  return { x, z, yaw, body, speed: 0 }
}
function steer(car, target, pace) {
  const dx = target.x - car.x,
    dz = target.z - car.z
  const error = wrap(Math.atan2(dz, dx) - car.yaw)
  car.body.setAngvel({ x: 0, y: clamp(-error * 6, -3.6, 3.6), z: 0 }, true)
  const v = car.body.linvel(),
    speed = pace * clamp(1 - Math.abs(error) * 0.36, 0.14, 1)
  car.body.setLinvel(
    {
      x: v.x + clamp(speed * Math.cos(car.yaw) - v.x, -15 * dt, 15 * dt),
      y: 0,
      z: v.z + clamp(speed * Math.sin(car.yaw) - v.z, -15 * dt, 15 * dt),
    },
    true,
  )
}
export class City {
  constructor({ vehicle, weather, aids }) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = dt
    this.aids = aids
    this.weather = weather
    this.grip = weather === 3 ? 0.7 : 1
    this.elapsed =
      this.tick =
      this.impact =
      this.wanted =
      this.escape =
      this.capture =
      this.cooldown =
      this.noticeUntil =
        0
    this.job = null
    this.waypoint = null
    this.reward = null
    this.look = 0
    const box = (x, z, w, d, h = 5) =>
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, h / 2, z))
    for (const block of blocks) for (const b of block.buildings) box(b.x, b.z, b.w, b.depth, b.h)
    for (const s of [-1, 1]) {
      box((edge + 21) * s, 0, 2, (edge + 21) * 2)
      box(0, (edge + 21) * s, (edge + 21) * 2, 2)
    }
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(edge + 22, 0.25, edge + 22).setTranslation(0, -0.25, 0),
    )
    const { length: l, width: w, x, z, rise: h } = ramp
    this.world.createCollider(
      RAPIER.ColliderDesc.convexHull(
        new Float32Array([
          -l / 2,
          0,
          -w / 2,
          -l / 2,
          0,
          w / 2,
          l / 2,
          0,
          -w / 2,
          l / 2,
          0,
          w / 2,
          l / 2,
          h,
          -w / 2,
          l / 2,
          h,
          w / 2,
        ]),
      ).setTranslation(x, 0, z),
    )
    const car = (model, x, z, yaw = 0) => {
      const state = vehicleState(model, x, z, yaw)
      state.body = attachCar(this.world, state)
      state.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true)
      return state
    }
    this.cars = [car(vehicle, -248, 5), car(spec(2), -240, 9), car(spec(1), -260, 9), car(spec(3), -225, 9)]
    for (let i = 0; i < 32; i++) {
      const id = i % 4
      this.cars.push(
        car(
          spec(id, { ...factory(id), color: (i + 2) % 7 }),
          streets[i % 8] + 55,
          streets[(i * 3 + Math.floor(i / 8)) % 9] - 9,
          Math.PI,
        ),
      )
    }
    this.active = this.cars[0]
    this.active.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().enabledTranslations(true, false, true).lockRotations().setCanSleep(false),
    )
    this.walker = { x: 0, z: 0, yaw: 0, body, speed: 0, stride: 0, facing: 0 }
    this.heading = 0
    this.world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.34).setMass(76), body)
    body.setEnabled(false)
    for (const b of blocks)
      for (const s of [-1, 1])
        for (let j = -1; j <= 1; j++) {
          box(b.x + j * 45, b.z + 67.3 * s, 0.31, 0.31)
          box(b.x + 67.3 * s, b.z + j * 45, 0.31, 0.31)
        }
    for (const { px, pz } of signalPoles) box(px, pz, 0.16, 0.16, 5.3)
    for (const { a, lane, sign } of streetSigns) {
      box(a, lane, 0.2, 0.2, 7.2)
      for (let j = 0; j < 2; j++) box(a, lane + sign * (1.8 + j * 0.68), 0.5, 0.5, 4.4)
    }
    for (const b of blocks)
      for (const side of [-1, 1])
        for (const j of [-51, -20, 20, 51]) {
          box(b.x + j, b.z + 65 * side, 0.32, 0.32, 4)
          box(b.x + 65 * side, b.z + j, 0.32, 0.32, 4)
        }
    this.traffic = []
    for (let i = 0; i < 18; i++) {
      const x = streets[i % 6],
        z = streets[(i * 3 + Math.floor(i / 6)) % 6],
        r = i % 2 ? 2.65 : -2.65
      const path = [
        point(x + r, z + r),
        point(x + 480 - r, z + r),
        point(x + 480 - r, z + 480 - r),
        point(x + r, z + 480 - r),
      ]
      if (r < 0) path.reverse()
      for (let k = 0; k < 4; k++) {
        const a = path[k],
          b = path[(k + 1) % 4],
          t = 0.14 + ((i * 17 + k * 7) % 31) * 0.022
        const actor = agent(
          this.world,
          a.x + (b.x - a.x) * t,
          a.z + (b.z - a.z) * t,
          Math.atan2(b.z - a.z, b.x - a.x),
        )
        this.traffic.push({ ...actor, path, index: (k + 1) % 4, pace: 10 + (i % 6) })
      }
    }
    this.world.step()
    this.patrol = []
    this.notify('M 查看地图和任务 · F 上下车 · 拖动画面环顾', 6)
  }
  get player() {
    return this.active || this.walker
  }
  get nearest() {
    return this.cars.reduce((a, b) => (distance(this.player, a) < distance(this.player, b) ? a : b))
  }
  get onFootGoal() {
    return !!this.job?.walks?.includes(this.step)
  }
  get fleeing() {
    return !!this.job && this.wanted > 0 && (this.job.escape || this.job.chase === this.step)
  }
  get objective() {
    return this.job ? this.job.points[this.step] : this.waypoint
  }
  notify(text, seconds = 3) {
    this.notice = text
    this.noticeUntil = this.elapsed + seconds
  }
  interact() {
    const p = this.player
    if (this.active) {
      if (p.speed > 2.7 || p.grounded < 3 || p.y > 1) {
        this.notify('停车后再下车')
        return
      }
      const spots = [-1.85, 1.85].map((side) =>
        point(p.x - Math.sin(p.yaw) * side, p.z + Math.cos(p.yaw) * side),
      )
      const spot = spots.find(
        (q) =>
          !this.world.intersectionWithShape({ x: q.x, y: 0.9, z: q.z }, rotation(0), new RAPIER.Ball(0.38)),
      )
      if (!spot) {
        this.notify('车门被挡住了')
        return
      }
      this.transition = { car: p, start: this.elapsed, enter: false, side: spot === spots[0] ? -1 : 1 }
      p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true)
      p.speed = 0
      p.throttle = false
      p.brake = false
      this.heading = this.walker.facing = p.yaw
      this.walker.body.setEnabled(true)
      moveBody(this.walker, spot.x, spot.z, this.heading)
      this.active = null
      this.notify('方向键移动 · Shift 奔跑 · 靠近停放的车按 F')
    } else {
      const car = this.nearest
      if (distance(car, p) > 3.45) {
        this.notify('靠近小地图上的车再按 F')
        return
      }
      this.walker.body.setEnabled(false)
      this.active = car
      this.transition = {
        car,
        start: this.elapsed,
        enter: true,
        side: (p.z - car.z) * Math.cos(car.yaw) - (p.x - car.x) * Math.sin(car.yaw) > 0 ? 1 : -1,
      }
      car.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
      this.notify('已驾驶 ' + car.spec.name)
    }
    this.look = 0
  }
  cameraDistance(angle, desired) {
    const p = this.player
    const c = Math.cos(angle),
      s = Math.sin(angle)
    let back = desired
    for (const offset of [-0.34, 0, 0.34]) {
      const ray = new RAPIER.Ray(
        { x: p.x - s * offset, y: this.active ? p.y + 1 : 1.5, z: p.z + c * offset },
        { x: -c, y: 0, z: -s },
      )
      const hit = this.world.castRay(ray, back, true, RAPIER.QueryFilterFlags.ONLY_FIXED)
      if (hit) back = Math.max(0.42, hit.timeOfImpact - 0.45)
    }
    return back
  }
  resetCar() {
    this.transition = null
    this.impact = 0
    const p = this.player,
      x = nearestStreet(p.x),
      z = nearestStreet(p.z)
    const alongX = Math.abs(x - p.x) > Math.abs(z - p.z)
    const target = alongX ? point(p.x, z + 6) : point(x - 6, p.z)
    moveBody(p, target.x, target.z, alongX ? 0 : Math.PI / 2)
    this.heading = this.walker.facing = p.yaw
    this.look = 0
    if (this.active) Object.assign(p, vehicleState(p.spec, p.x, p.z, p.yaw))
  }
  accept(id) {
    this.job = jobs[id]
    this.step = 0
    this.waypoint = null
    this.airtime = 0
    this.deadline = this.elapsed + this.job.limit
    if (this.job.escape) this.alert(2)
    this.notify(this.job.lines?.[0] ?? this.job.brief, 5)
  }
  alert(level) {
    this.wanted = clamp(Math.max(level, this.wanted), 1, 3)
    this.escape = 0
    this.cooldown = 4
    const p = this.player
    while (this.patrol.length < this.wanted) {
      const n = this.patrol.length,
        origin = entrances(p)[0]
      const side = origin.z > 0 ? -1 : 1
      const spawn = [
        point(origin.x, origin.z + side * 95),
        point(origin.x + (origin.x > 0 ? -120 : 120), origin.z),
        point(origin.x, origin.z + side * 150),
      ][n]
      if (distance(spawn, p) < 52) {
        spawn.x = origin.x
        spawn.z = origin.z + side * 198
      }
      const car = agent(this.world, spawn.x, spawn.z, Math.atan2(p.z - spawn.z, p.x - spawn.x))
      car.target = route(car, p)[0]
      this.patrol.push(car)
    }
  }
  clearPatrol() {
    for (const car of this.patrol) this.world.removeRigidBody(car.body)
    this.patrol = []
    this.wanted = this.capture = this.escape = 0
    this.cooldown = 8
  }
  objectives() {
    const p = this.player,
      job = this.job
    if (this.wanted) {
      const closest = Math.min(...this.patrol.map((c) => distance(p, c)))
      this.escape = closest > 130 ? this.escape + dt : 0
      this.capture = closest < 7 && p.speed < 3 ? this.capture + dt : Math.max(0, this.capture - dt * 2)
      if (this.escape >= 6) {
        this.clearPatrol()
        this.notify('成功甩开追捕')
      }
      if (this.capture >= 4) {
        this.clearPatrol()
        this.job = null
        this.notify(job ? '已被截停 · 任务中断' : '已被截停')
        return
      }
    }
    if (!job) {
      if (this.waypoint && distance(p, this.waypoint) < 9) {
        this.waypoint = null
        this.notify('已到达目的地')
      }
      return
    }
    if (this.elapsed > this.deadline) {
      this.job = null
      this.notify('任务超时，可在地图重新接取')
      return
    }
    if (this.fleeing) return
    if (job.jump === this.step) {
      if (this.active && !p.grounded && Math.abs(p.z - ramp.z) < 6 && p.x > ramp.x && p.x < -150)
        this.airtime += dt
      if (this.airtime < 0.15 || p.grounded !== 4 || Math.abs(p.roll) > 0.45) return
    }
    if (distance(p, this.objective) > (this.onFootGoal ? 3 : 12) || this.onFootGoal === !!this.active) return
    this.step++
    if (job.chase === this.step) this.alert(2)
    if (this.step === job.points.length) {
      this.reward = job
      this.job = null
      this.notify(`任务完成 · ${job.name}  +${job.prize} CR`, 4)
    } else if (job.lines) this.notify(job.lines[this.step], 5)
    else
      this.notify(this.onFootGoal ? '下车步行到标记点取信' : this.active ? '已通过检查点' : '已取信，回到车上')
  }
  update(input) {
    this.elapsed = ++this.tick * dt
    if (this.transition && this.elapsed - this.transition.start >= 0.84) this.transition = null
    this.cooldown -= dt
    this.impact = Math.max(0, this.impact - 3 * dt)
    const p = this.player
    if (this.active) drive(p.body, p, this, input)
    else {
      const forward = Number(!!input.gas) - Number(!!input.brake),
        right = input.turn
      const speed = input.run ? 7.5 : 4.3
      if (forward || right) p.yaw = this.heading + Math.atan2(right, forward)
      p.body.setLinvel(
        forward || right
          ? { x: speed * Math.cos(p.yaw), y: 0, z: speed * Math.sin(p.yaw) }
          : { x: 0, y: 0, z: 0 },
        true,
      )
      p.facing += clamp(wrap(p.yaw - p.facing), -12 * dt, 12 * dt)
      p.stride += dt * p.speed * 2.25
    }
    for (const car of this.traffic) {
      if (distance(car, car.path[car.index]) < 13) car.index = (car.index + 1) % 4
      const target = car.path[car.index]
      const gap = distance(car, p),
        dx = p.x - car.x,
        dz = p.z - car.z
      const yieldToPlayer =
        gap < 17 &&
        dx * Math.cos(car.yaw) + dz * Math.sin(car.yaw) > 0 &&
        Math.abs(dx * Math.sin(car.yaw) - dz * Math.cos(car.yaw)) < 2.3
      const horizontal = Math.abs(target.x - car.x) > Math.abs(target.z - car.z)
      const x = nearestStreet(car.x),
        z = nearestStreet(car.z)
      const ahead = horizontal
        ? (x - car.x) * Math.sign(target.x - car.x)
        : (z - car.z) * Math.sign(target.z - car.z)
      let pace = distance(car, target) < 38 ? 7 : car.pace
      if (ahead > 17 && ahead < 42 && signal(x, z, this.elapsed, horizontal) !== 'green')
        pace = Math.min(pace, Math.max(0, ahead - 20))
      // Give way before the stop line when a fast vehicle is approaching across our path.
      const approach = (x - p.x) * Math.cos(p.yaw) + (z - p.z) * Math.sin(p.yaw)
      const offset = (x - p.x) * Math.sin(p.yaw) - (z - p.z) * Math.cos(p.yaw)
      if (
        ahead > 13 &&
        ahead < 46 &&
        Math.abs(offset) < 12 &&
        approach > 0 &&
        approach < 3 * p.speed &&
        Math.abs(horizontal ? Math.sin(p.yaw) : Math.cos(p.yaw)) > 0.75
      )
        pace = Math.min(pace, Math.max(0, ahead - 17))
      if (yieldToPlayer) pace = Math.min(pace, Math.max(0, gap - 6))
      const c = Math.cos(car.yaw),
        s = Math.sin(car.yaw)
      for (const other of this.traffic) {
        const a = other.x - car.x,
          b = other.z - car.z,
          d = a * c + b * s
        if (d > 0 && d < 18 && Math.abs(a * s - b * c) < 2.2) pace = Math.min(pace, Math.max(0, d - 5.5))
      }
      steer(car, target, pace)
    }
    for (const car of this.patrol) {
      if (this.tick % 20 === 0 || distance(car, car.target) < 8) {
        const lead = car === this.patrol[0] ? 0 : Math.min(54, p.speed * 1.4, distance(car, p) * 0.42)
        const next = point(
          clamp(p.x + Math.cos(p.yaw) * lead, -edge, edge),
          clamp(p.z + Math.sin(p.yaw) * lead, -edge, edge),
        )
        car.target = route(car, next)[0]
      }
      const gap = distance(p, car),
        stop = this.active ? 4.8 : 3.3
      const closing = Math.sqrt(22 * Math.max(0, gap - stop))
      steer(
        car,
        car.target,
        Math.min(23 + this.wanted * 3, 8 + distance(car, car.target) * 0.49, p.speed + closing),
      )
    }
    const before = p.body.linvel()
    this.world.step()
    if (this.active) syncCar(p.body, p)
    for (const car of this.traffic) syncCar(car.body, car)
    for (const car of this.patrol) syncCar(car.body, car)
    if (this.active) {
      const hit = impact(p.body, p, before)
      p.distance += p.speed * dt
      if (hit > 2) this.impact = clamp(hit / 12, 0.32, 1)
      if (this.cooldown <= 0 && ((hit > 6 && p.speed > 5) || p.speed > 48) && this.wanted < 3)
        this.alert(this.wanted + 1)
    } else {
      const pos = p.body.translation()
      p.x = pos.x
      p.z = pos.z
      p.speed = Math.hypot(before.x, before.z)
    }
    this.objectives()
  }
  dispose() {
    this.world.free()
  }
}
