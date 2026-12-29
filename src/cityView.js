import { driver } from './driver.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { streetSigns, signalPoles, streets, blocks, distance, edge, signal, ramp } from './city.js'
import { texture, pavement, foliageMaterial } from './scenery.js'
import { createCar } from './car.js'
import { entryGap } from './roads.js'
import { buildRoads } from './roadView.js'
import { paints } from './career.js'

function streetScene(scene, city, normal) {
  const {weather}=city
  let seed = 1369
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const lit = weather === 1 || weather === 2 || city.aids.cycle
  const cube = new T.BoxGeometry(),
    leaf = new T.IcosahedronGeometry(1, 1),
    ball = new T.SphereGeometry(1, 8, 6)
  const matte = new T.MeshLambertMaterial(),
    bulb = new T.MeshBasicMaterial()
  const positions = leaf.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(positions, i)
    p.multiplyScalar(1 + 0.19 * Math.sin(p.x * 18 + p.y * 26 + p.z * 31))
    positions.setXYZ(i, p.x, p.y, p.z)
  }
  leaf.computeVertexNormals()
  const groups = new Map(),
    temp = new T.Object3D()
  function place(x, y, z, w, h, d, color, material = matte, geo = cube, ry = 0, rz = 0) {
    const key =
      material.id + ':' + geo.id + ':' + Math.floor((x + edge) / 320) + ':' + Math.floor((z + edge) / 320)
    if (!groups.has(key)) groups.set(key, { material, geo, items: [] })
    temp.position.set(x, y, z)
    temp.rotation.set(0, ry, rz)
    temp.scale.set(w, h, d)
    temp.updateMatrix()
    groups.get(key).items.push([temp.matrix.clone(), new T.Color(color)])
  }
  const road = pavement(normal, weather === 3, random)
  if (weather === 1) {
    road.roughness = 0.47
    road.metalness = 0.11
    road.normalScale.setScalar(0.16)
    road.color.set(0xadb5c6)
  }
  buildRoads(scene,road,place,matte,bulb,cube)
  for (const axis of [0, 1]) {
    const line = (a, b, y, l, w, h, c, mat, geo) =>
      axis ? place(b, y, a, w, h, l, c, mat, geo) : place(a, y, b, l, h, w, c, mat, geo)
    for (const s of streets)
      for (let k = 0; k < streets.length - 1; k++) {
        const u = streets[k] + 80
        for (const side of [-1, 1]) {
          line(u, s + side * 0.19, 0.014, 125, 0.135, 0.019, 0xffbd3f)
          line(u, s + side * 10.5, 0.016, 126, 0.18, 0.019, 0xf2eee1)
          for (let j = -7; j <= 7; j++) line(u + j * 8, s + side * 5.6, 0.015, 3.6, 0.15, 0.019, 0xebecee)
          for (let j = -8; j <= 8; j++) line(u + side * 65, s + j * 1.19, 0.013, 3.6, 0.61, 0.018, 0xe5ddd2)
          for (let j = -1; j <= 1; j++) {
            const x = u + j * 45,
              lane = s + side * 12.7
            if(axis?entryGap(lane,x):entryGap(x,lane))continue
            line(x, lane, 3.6, 0.17, 0.17, 7.2, 0x444344)
            line(x, lane, 1, 0.36, 0.36, 2, 0x454346)
            line(x, lane, 7.2, 0.18, 2.65, 0.16, 0xab8050)
            for (let i = -2; i <= 2; i++) {
              const h = 7.56 + 0.64 * (1 - Math.abs(i) / 2)
              line(x, lane + i * 0.63, (h + 7.2) / 2, 0.09, 0.09, h - 7.2, 0xb3833b)
              line(
                x,
                lane + i * 0.63,
                h,
                0.24,
                0.24,
                0.29,
                lit ? new T.Color(3.2, 1.8, 0.7) : 0xfff2da,
                bulb,
                ball,
              )
            }
            if (j === 0) {
              line(x, lane, 5, 0.17, 1.09, 2.1, 0xb01b1f)
              line(x, lane, 4.03, 0.19, 1.13, 0.08, 0xffb841, bulb)
            }
          }
        }
      }
    for (const sign of [-1, 1]) {
      line(0, sign * (edge + 21), 2.5, 2 * edge + 45, 2, 5, 0xa24c3b)
      line(0, sign * (edge + 21), 5, 2 * edge + 47, 2.7, 0.54, 0x33323a)
      for (let i = -edge; i <= edge; i += 20) line(i, sign * (edge + 21), 2.5, 1.05, 2.8, 5.3, 0x82776b)
    }
  }
  const { x: rx, z: rz, width: w, length: l, rise: h } = ramp,
    angle = Math.atan2(h, l)
  const slopeLength = Math.hypot(l, h)
  place(rx, h / 2 - 0.08, rz, slopeLength, 0.16, w, 0x4a4b52, matte, cube, 0, angle)
  for (const side of [-1, 1]) {
    place(rx, h / 2 + 0.02, rz + side * (w / 2 - 0.12), slopeLength, 0.05, 0.21, 0xffba15, bulb, cube, 0, angle)
    for (let j = 0; j < 10; j++) {
      const size = ((j + 0.5) * h) / 10
      place(rx - l / 2 + 1 + j * 2, size / 2, rz + side * (w / 2 - 0.15), 1.98, size, 0.21, 0x383942)
    }
  }
  const lights = [],
    heads = new T.InstancedMesh(ball, bulb, signalPoles.length * 3)
  heads.frustumCulled = false
  scene.add(heads)
  for (const { x, z, horizontal, dir, px, pz } of signalPoles) {
    place(px, 5.25, pz, horizontal ? 0.26 : 0.68, 1.88, horizontal ? 0.68 : 0.26, 0x111822)
    place(px, 2.2, pz, 0.13, 4.4, 0.13, 0x434449)
    for (let j = 0; j < 3; j++) {
      temp.position.set(px - (horizontal ? dir * 0.16 : 0), 5.83 - j * 0.58, pz - (horizontal ? 0 : dir * 0.16))
      temp.scale.setScalar(0.227)
      temp.updateMatrix()
      heads.setMatrixAt(lights.length, temp.matrix)
      lights.push({ x, z, horizontal, phase: ['red', 'amber', 'green'][j] })
    }
  }
  const facades = [0, 1, 2].map((type) => {
    const map = texture(512, 1024, (ctx, w, h) => {
      ctx.fillStyle = ['#a09382', '#424c5a', '#213148'][type]
      ctx.fillRect(0, 0, w, h)
      const dx = type === 0 ? 64 : 24,
        dy = type === 0 ? 1024 : type === 1 ? 128 : 48
      for (let x = 0; x < w; x += dx)
        for (let y = 0; y < h; y += dy) {
          const on = lit && random() > 0.69
          const pane = ctx.createLinearGradient(0, y, 0, y + dy)
          const level = random()
          pane.addColorStop(0, on ? '#f9d093' : level > 0.64 ? '#516073' : '#30394a')
          pane.addColorStop(0.18, on ? '#fff3ca' : level > 0.64 ? '#657a88' : '#344254')
          pane.addColorStop(1, on ? '#6f5756' : '#101929')
          ctx.fillStyle = pane
          ctx.fillRect(x + 1, y + 2, dx - 2, dy * 0.88)
          ctx.fillStyle = '#08122380'
          ctx.fillRect(x + 2, y + 2, dx * 0.12, dy * 0.88)
          ctx.fillRect(x + 1, y + dy * 0.28, dx - 2, dy * 0.022)
          if (on) {
            for (let k = 0; k < 4; k++) ctx.fillRect(x + random() * dx, y + dy * 0.63, dx * 0.21, dy * 0.25)
            ctx.fillStyle = '#fff8da'
            ctx.fillRect(x + 4, y + dy * 0.095, dx - 9, dy * 0.036)
          }
        }
    })
    return new T.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: lit ? 0x9d968a : 0x000000,
      metalness: 0.18,
      roughness: 0.48,
    })
  })
  const roadNames = [
    '北五环路',
    '北苑路',
    '鼓楼大街',
    '东华北路',
    '建国路',
    '广渠路',
    '南城路',
    '天桥南街',
    '南五环路',
  ]
  const boards = roadNames.map(
    (name) =>
      new T.MeshBasicMaterial({
        map: texture(512, 144, (ctx, w, h) => {
          ctx.fillStyle = '#115098'
          ctx.fillRect(0, 0, w, h)
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 6
          ctx.strokeRect(5, 5, w - 10, h - 10)
          ctx.fillStyle = 'white'
          ctx.font = 'bold 72px Microsoft YaHei'
          ctx.textAlign = 'center'
          ctx.fillText(name, 256, 98)
          for (const x of [60, 450]) {
            ctx.beginPath()
            ctx.moveTo(x - 24, 60)
            ctx.lineTo(x, 37)
            ctx.lineTo(x + 24, 60)
            ctx.moveTo(x, 37)
            ctx.lineTo(x, 106)
            ctx.stroke()
          }
        }),
      }),
  )
  for (const { a, lane, sign, z, i } of streetSigns) {
    place(a, 3.6, lane, 0.19, 7.2, 0.19, 0x4a4b51)
    place(a, 6.8, z + sign * 6.9, 0.16, 0.18, 9.6, 0x363b4b)
    place(a, 6.53, z + sign * 6, 0.28, 1.64, 6, 0xffffff, boards[i])
    for (let j = 0; j < 2; j++) place(a, 2.2, lane + sign * (1.8 + j * 0.68), 0.5, 4.4, 0.5, 0x394955)
  }
  const names = [
    '东华书店',
    '京味小馆',
    '美术空间',
    '城市便利',
    '茶  社',
    '京城车行',
    '国贸中心',
    '云端酒店',
    '北辰广场',
  ]
  const signs = names.map(
    (name, i) =>
      new T.MeshBasicMaterial({
        map: texture(512, 96, (ctx, w, h) => {
          ctx.fillStyle = ['#21394a', '#9d241f', '#132130', '#08695e'][i % 4]
          ctx.fillRect(0, 0, w, h)
          ctx.font = 'bold 68px Microsoft YaHei, sans-serif'
          ctx.fillStyle = '#ffe6b3'
          ctx.textAlign = 'center'
          ctx.fillText(name, 256, 73)
        }),
      }),
  )
  const foliage = foliageMaterial(random)
  const wood = new T.CylinderGeometry(0.34, 0.53, 1, 10)
  const branch = new T.PlaneGeometry(1, 1)
  function tree(x, z, scale = 1) {
    place(x, 2 * scale, z, 0.38, 4.5 * scale, 0.38, 0x563e30, matte, wood)
    for (let j = 0; j < 8; j++) {
      const t = j * 2.4,
        r = j < 6 ? 0.92 + random() * 0.81 : 0.55
      place(
        x + Math.cos(t) * 0.52,
        3.5 * scale,
        z + Math.sin(t) * 0.52,
        0.13,
        2.6 * scale,
        0.13,
        0x503627,
        matte,
        wood,
        -t,
        -0.54,
      )
      const cx = x + Math.cos(t) * r,
        cy = (4.35 + random() * 1.12 + (j > 5 ? 1.5 : 0)) * scale,
        cz = z + Math.sin(t) * r
      const color = [0x7d9139, 0xbdae4c, 0x4f783a, 0x879934][j % 4]
      place(cx, cy, cz, 0.95 * scale, 1.03 * scale, 0.95 * scale, 0x43512a, matte, leaf, random() * 6)
      for (let k = 0; k < 3; k++)
        place(
          cx,
          cy,
          cz,
          (3.58 + random() * 0.93) * scale,
          (3.33 + random() * 1.45) * scale,
          1,
          color,
          foliage,
          branch,
          t + (k * Math.PI) / 3,
          random() - 0.5,
        )
    }
  }
  const paving = new T.MeshStandardMaterial({
    map: texture(512, 512, (ctx, w, h) => {
      for (let j = 0; j < 16; j++)
        for (let i = 0; i < 8; i++) {
          const v = 164 + Math.floor(random() * 42)
          ctx.fillStyle = '#686560'
          ctx.fillRect(i * 64, j * 32, 64, 32)
          ctx.fillStyle = 'rgb(' + v + ',' + (v - 3) + ',' + (v - 7) + ')'
          ctx.fillRect(i * 64 + 1, j * 32 + 1, 63, 31)
        }
    }),
    roughness: 0.88,
  })
  paving.map.wrapS = paving.map.wrapT = T.RepeatWrapping
  paving.map.repeat.set(26, 26)
  for (const block of blocks) {
    const { x, z, kind } = block
    if(!['garage','meet','interchange'].includes(kind)&&Math.abs(z)!==400)
      place(x, 0.015, z, 137, 0.053, 137, kind === 'park' ? 0x697d34 : 0xdedbd8, kind === 'park' ? matte : paving)
    if (kind === 'park') {
      for (let i = 0; i < 49; i++) tree(x + random() * 118 - 59, z + random() * 118 - 59, 1 + random() * 0.6)
      for (let j = 0; j < 140; j++) {
        const a = x + (random() * 59 + 5) * (j % 2 ? 1 : -1),
          b = z + (random() * 59 + 5) * (j % 3 ? 1 : -1)
        const size = 0.26 + random() * 0.76
        if (j % 6 === 0) place(a, 0.22 * size, b, 1.45 * size, size * 0.82, size, 0x7d786e, matte, leaf, j)
        else
          for (let k = 0; k < 3; k++)
            place(a, 0.22 * size, b, size, 0.74 * size, 1, 0x7d9338, foliage, branch, k * 1.05)
      }
      place(x, 0.047, z, 136, 0.02, 6, 0xd3bd97)
      place(x, 0.047, z, 6, 0.02, 136, 0xd3bd97)
    }
    for (const s of [-1, 1])
      for (const j of [-51, -20, 20, 51]) {
        tree(x + j, z + s * 65)
        tree(x + s * 65, z + j)
      }
    if(kind==='drum'){
      place(x,4,z,48,8,36,0x9a392e)
      for(const side of [-1,1]){
        place(x,3,z+side*18.1,7,6,.28,0x3a2224)
        for(let i=-5;i<=5;i++){
          place(x+i*4,8.7,z+side*17.5,.48,1.5,.48,0xe8d8be)
          if(i%2===0)place(x+i*4,6.3,z+side*18.5,.69,1,.69,0xff5124,bulb,ball)
        }
      }
      for(const tier of [0,1]){
        const y=8+tier*10,w=40-tier*7,d=28-tier*7
        place(x,y+3.6,z,w,7.2,d,0x692a27)
        for(const side of [-1,1])for(let j=-4;j<=4;j++){
          const u=x+w*j/9
          place(u,y+4,z+side*d/2,2.9,4,.3,0xffb55b,bulb)
          place(u+1.8,y+3.6,z+side*(d/2+.7),.54,7.2,.54,0xc42e1e)
          place(u,y+4,z+side*(d/2+.2),.16,4,.12,0x502424)
        }
        for(let k=0;k<8;k++){
          place(x,y+7.2+k*.42,z,w+8-k*2,.47,d+8-k*3.1,k===0?0xffb646:0x21463f,k===0?bulb:matte)
        }
      }
      continue
    }
    for (const b of block.buildings) {
      const { x: bx, z: bz, h, w, depth, n } = b
      const wall = kind === 'court',
        tower = kind === 'tower'
      place(bx, h / 2, bz, w, h, depth, wall ? 0xa44131 : 0xffffff, wall ? matte : facades[tower ? 2 : 1])
      place(bx, h, bz, w + 1, 0.61, depth + 1, wall ? 0x3c4151 : lit ? 0xffca7b : 0x9fa9ba, wall ? matte : bulb)
      if (wall) {
        for (let i = 0; i < 5; i++)
          place(bx, h + 0.54 + i * 0.69, bz, w + 2 - i * 5, 0.78, depth + 2 - i * 5, 0x424652)
      } else {
        for (const s of [-1, 1])
          for (const t of [-1, 1])
            place(bx + s * (w * 0.5 - 0.24), h / 2, bz + t * (depth * 0.5 - 0.24), 0.85, h, 0.85, 0xa8a29a)
        for (const sign of [-1, 1]) {
          for (let j = 1; j < (tower ? 10 : 4); j++) {
            const y = (h * j) / (tower ? 10 : 4)
            place(bx, y, bz + (sign * depth) / 2, w, 0.18, 0.42, 0x565e69)
            place(bx + (sign * w) / 2, y, bz, 0.42, 0.18, depth, 0x565e69)
          }
          for (let j = -1; j <= 1; j++) {
            place(bx + j * 16, 2.2, bz + sign * (depth / 2 + 0.37), 0.14, 4.39, 0.14, 0x9d927c)
            place(bx + j * 16, 4, bz + sign * (depth / 2 + 0.87), 13, 0.12, 1.86, 0x484446)
            place(
              bx + j * 16,
              3.91,
              bz + sign * (depth / 2 + 1.68),
              12.8,
              0.065,
              0.065,
              lit ? 0xffcf8c : 0xe0e0d9,
              bulb,
            )
          }
        }
        if (tower) place(bx, h + 2, bz, 30, 4, 28, 0x677485)
      }
      const side = Math.sign(bz - z),
        sign = signs[tower ? 6 + (n % 3) : n % 6]
      for (let i = -1; i <= 1; i++) {
        place(bx + i * 16, 2.05, bz + side * depth * 0.5, 14, 4, 0.38, 0xd6d1c6, facades[0])
        place(bx + i * 16, 4.82, bz + side * depth * 0.5, 14, 1.44, 0.54, 0x161d28)
      }
      for (const j of [-1, 0, 1])
        place(
          bx + j * 16,
          4.82,
          bz + side * (depth * 0.5 + 0.42),
          11,
          1.53,
          0.12,
          0xffffff,
          signs[(n + j + 1) % names.length],
        )
      place(bx + Math.sign(bx - x) * (w * 0.5 + 0.32), 4.82, bz, 0.12, 2, 13, 0xffffff, sign)
      if (wall)
        for (const a of [-1, 1])
          place(bx + 7 * a, 3.81, bz + side * (depth * 0.5 + 0.6), 0.52, 0.78, 0.52, 0xff3513, bulb, ball)
    }
  }
  // The centre boulevard looks east towards a flared, illuminated tower.
  for (let j = 0; j < 90; j++) {
    const width = 34 + 16 * ((j - 48) / 48) ** 2
    place(edge + 88, j * 2 + 1, -32, width, 2.02, width, 0x37495e)
    place(
      edge + 88,
      j * 2 + 1.94,
      -32,
      width + 0.08,
      j > 83 ? 1.82 : 0.16,
      width + 0.08,
      j > 83 ? 0xffc270 : 0x93b9e1,
      bulb,
    )
  }
  for (let j = 0; j < 52; j++) {
    for (const sign of [-1, 1]) place(edge + 70, j * 2, 86 + sign * (50 - j * 0.47), 26, 2.06, 26, 0x475362)
    if (j >= 43) place(edge + 70, j * 2, 86, 26, 2.06, 55, 0x415467)
  }
  for (const { material, geo, items } of groups.values()) {
    const batch = new T.InstancedMesh(geo, material, items.length)
    items.forEach(([matrix, color], i) => {
      batch.setMatrixAt(i, matrix)
      batch.setColorAt(i, color)
    })
    batch.receiveShadow = material !== bulb
    batch.castShadow = !material.isMeshBasicMaterial
    scene.add(batch)
  }
  let lastPhase = -1
  const colors = {
    red: new T.Color(4, 0.025, 0.015),
    amber: new T.Color(4, 1.9, 0.01),
    green: new T.Color(0.02, 3, 0.45),
    off: new T.Color(0.022, 0.028, 0.034),
  }
  return (time) => {
    if (Math.floor(time) === lastPhase) return
    lastPhase = Math.floor(time)
    if(city.aids.cycle){
      road.roughness=.79-.59*city.rain
      road.metalness=.035+.23*city.rain
      for(const mat of facades)mat.emissiveIntensity=Math.min(1,city.phase,4-city.phase)
    }
    lights.forEach(({ x, z, horizontal, phase }, i) =>
      heads.setColorAt(i, signal(x, z, time, horizontal) === phase ? colors[phase] : colors.off),
    )
    heads.instanceColor.needsUpdate = true
  }
}

function pedestrians(scene) {
  const dummy = new T.Object3D(),
    tint = new T.Color(),
    batches = []
  // Articulated silhouettes use the same geometry per body part across the entire crowd.
  function part(profile, count = 1) {
    const geometry = new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      12,
    )
    const batch = new T.InstancedMesh(geometry, new T.MeshLambertMaterial(), blocks.length * 4 * count)
    batch.frustumCulled = false
    batch.castShadow = true
    scene.add(batch)
    batches.push(batch)
    return (x, y, z, color, swing = 0, depth = 1) => {
      dummy.position.set(x, y, z)
      dummy.rotation.z = swing
      dummy.scale.set(depth, 1, 1)
      dummy.updateMatrix()
      batch.setMatrixAt(batch.count, dummy.matrix)
      batch.setColorAt(batch.count++, tint.set(color))
    }
  }
  const face = part([
    [0.06, -0.18],
    [0.058, -0.093],
    [0.086, -0.063],
    [0.103, 0.06],
    [0.07, 0.122],
    [0, 0.137],
  ])
  const hair = part([
    [0.102, 0.027],
    [0.108, 0.081],
    [0.082, 0.128],
    [0.043, 0.15],
    [0, 0.154],
  ])
  const jacket = part([
    [0, -0.515],
    [0.183, -0.514],
    [0.165, -0.365],
    [0.203, -0.072],
    [0.191, 0],
    [0.077, 0.056],
    [0, 0.059],
  ])
  const sleeve = part(
    [
      [0, -0.575],
      [0.048, -0.57],
      [0.059, -0.325],
      [0.078, -0.053],
      [0.059, 0.011],
      [0, 0.032],
    ],
    2,
  )
  const trousers = part(
    [
      [0.063, -0.818],
      [0.083, -0.52],
      [0.078, -0.414],
      [0.102, -0.071],
      [0.084, 0.052],
      [0, 0.074],
    ],
    2,
  )
  const hand = part(
      [
        [0.012, -0.091],
        [0.036, -0.06],
        [0.038, 0.031],
      ],
      2,
    ),
    shoe = part(
      [
        [0.062, -0.042],
        [0.069, -0.012],
        [0.054, 0.049],
        [0, 0.079],
      ],
      2,
    )
  const walkers = blocks.map((block, i) =>
    Array.from({ length: 4 }, (_, j) => ({ phase: (37 * i + 53 * j) % 220 })),
  )
  let last = 0
  return (p, t) => {
    const dt = Math.min(0.2, t - last)
    last = t
    for (const batch of batches) batch.count = 0
    for (const [i, block] of blocks.entries()) {
      if (distance(p, block) > 215) continue
      for (let j = 0; j < 4; j++) {
        const actor = walkers[i][j],
          phase = actor.phase
        const crossing = j === 0 && block.x < edge - 80
        const span = crossing ? 32 : 110,
          dir = Math.sign((phase % (2 * span)) - span) || 1
        const x = block.x + (crossing ? 80 : 0) + Math.abs((phase % (2 * span)) - span) - span / 2
        const z = block.z + (j % 2 ? 1 : -1) * (crossing ? 65 : 62 + j * 0.49)
        const wait =
          crossing &&
          Math.abs(x - block.x - 80) > 12 &&
          (x - block.x - 80) * dir < 0 &&
          signal(block.x + 80, block.z - 80, t, true) !== 'green'
        const dodge = (p.x - x) * dir > 0 && Math.hypot(p.x - x, p.z - z) < 3.3
        const speed = wait ? 0 : dodge ? -1 : crossing ? 2.65 : 1.1 + j * 0.14
        actor.phase += speed * dt
        const swing = speed ? Math.sin(phase * 4) * 0.33 : 0,
          shirt = [0xd79535, 0x304356, 0x942727, 0xdadbd9, 0x396256][(i + j) % 5]
        const h = 1.435 - 0.034 * Math.abs(swing) * 3
        face(x + 0.035 * dir, h + 0.179, z, 0xd69974)
        hair(x + 0.023 * dir, h + 0.179, z, 0x241e23)
        jacket(x, h, z, shirt, 0, 0.71)
        for (const side of [-1, 1]) {
          const a = swing * side,
            shift = Math.sin(a)
          trousers(x, h - 0.48, z + side * 0.091, 0x222738, a, 1.15)
          shoe(
            x + shift * 0.818 + 0.04 * dir,
            h - 0.48 - 0.817 * Math.cos(a),
            z + side * 0.091,
            0x171820,
            0,
            1.82,
          )
          sleeve(x, h, z + side * 0.215, shirt, -a, 1.06)
          hand(x - shift * 0.564, h - 0.564 * Math.cos(a), z + side * 0.215, 0xc28d69, -a)
        }
      }
    }
    for (const batch of batches) {
      batch.instanceMatrix.needsUpdate = true
      batch.instanceColor.needsUpdate = true
    }
  }
}
// Each moving traffic car is a single draw call, with shared geometry per paint colour.
function sedan(color, patrol) {
  const parts = []
  function part(c, g) {
    const rgb = new T.Color(c),
      a = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < a.length; i += 3) rgb.toArray(a, i)
    g.setAttribute('color', new T.BufferAttribute(a, 3))
    parts.push(g)
  }
  const box = (c, w, h, d, x, y, z, r = 0.035) =>
    part(c, new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z))
  box(color, 1.96, 0.687, 4.43, 0, 0.575, 0, 0.178)
  const cabin = new RoundedBoxGeometry(1.77, 0.674, 3.11, 1, 0.157),
    pos = cabin.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.337
    pos.setXYZ(i, pos.getX(i) * (1 - 0.231 * t), pos.getY(i) + 1.098, pos.getZ(i) * (1 - 0.71 * t) + 0.2)
  }
  cabin.computeVertexNormals()
  part(0x101e2e, cabin)
  box(color, 1.46, 0.077, 1.66, 0, 1.416, 0.2)
  box(0x1b2028, 1.57, 0.19, 0.062, 0, 0.413, -2.21)
  box(0x133e74, 0.438, 0.123, 0.052, 0, 0.597, 2.214)
  for (const s of [-1, 1]) {
    box(0xff2511, 0.56, 0.13, 0.058, s * 0.63, 0.728, 2.204)
    box(0xf9ffee, 0.59, 0.14, 0.058, s * 0.64, 0.73, -2.2)
    if (patrol) box(0x1c3c6d, 0.05, 0.25, 3.78, s * 0.972, 0.71, 0)
    box(0x121315, 0.05, 0.5, 0.064, s * 0.809, 1.151, 0.19)
    box(color, 0.209, 0.117, 0.16, s * 0.984, 0.994, -0.868)
    for (const z of [-1.34, 1.34])
      for (const [r, w, x, c] of [
        [0.35, 0.285, 0.873, 0x14151a],
        [0.238, 0.025, 1.014, 0x89909c],
        [0.112, 0.026, 1.023, 0x2e3039],
      ]) {
        part(
          c,
          new T.CylinderGeometry(r, r, w, 20)
            .rotateZ(Math.PI / 2)
            .translate(x * s, 0.35, z)
            .toNonIndexed(),
        )
      }
  }
  return mergeGeometries(parts)
}
export function cityScene(scene, city, assets) {
  const updateLights = streetScene(scene, city, assets.normal)
  const walk = driver(scene, assets),
    crowd = pedestrians(scene),
    models = new Map(),
    geos = new Map(),
    lamps = []
  const surface = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.36, roughness: 0.34 })
  function carMesh(hex, police = false) {
    if (!geos.has(hex)) geos.set(hex, sedan(hex, police))
    const mesh = new T.Mesh(geos.get(hex), surface)
    scene.add(mesh)
    mesh.castShadow = true
    if (police)
      for (const sign of [-1, 1]) {
        const bar = new T.Mesh(
          new T.BoxGeometry(0.61, 0.17, 0.32),
          new T.MeshBasicMaterial({ color: sign > 0 ? 0x006aff : 0xff1616 }),
        )
        bar.position.set(0.32 * sign, 1.54, 0.12)
        mesh.add(bar)
        lamps.push(bar)
      }
    return mesh
  }
  const traffic = city.traffic.map((_, i) =>
    carMesh([0xf9f9ef, 0x1c2537, 0x226677, 0xd19630, 0x445055, 0x922432][i % 6]),
  )
  const police = [0, 1, 2].map(() => carMesh(0xf3f5fb, true))
  const rival=carMesh(0xff781d)
  const distant=city.cars.map(car=>carMesh(paints[car.spec.build.color]))
  const beacon = new T.Group(),
    gold = new T.MeshBasicMaterial({ color: new T.Color(3, 1.47, 0.06), side: T.DoubleSide })
  const ring = new T.Mesh(new T.RingGeometry(4.7, 5, 48), gold)
  ring.rotation.x = -Math.PI / 2
  const arrow = new T.Mesh(new T.ConeGeometry(0.92, 1.55, 4), gold)
  arrow.rotation.x = Math.PI
  const column = new T.Mesh(
    new T.CylinderGeometry(4.95, 4.95, 12, 48, 1, true),
    new T.MeshBasicMaterial({ color: 0xffc646, transparent: true, opacity: 0.13, depthWrite: false }),
  )
  column.position.y = 6
  beacon.add(ring, arrow, column)
  scene.add(beacon)

  function update(shadowMaterial) {
    const p = city.player
    updateLights(city.elapsed)
    const tr = city.transition
    const phase = tr ? (city.elapsed - tr.start) / 0.84 : 0
    const open = tr ? tr.side * 1.07 * Math.sin(Math.PI * phase) ** 0.72 : 0
    if (tr) {
      const { car, side, enter } = tr,
        t = T.MathUtils.smoothstep(enter ? phase : 1 - phase, 0.18, 0.87)
      const c = Math.cos(car.yaw),
        s = Math.sin(car.yaw),
        w = city.walker
      const seatX = car.x - s * 0.43 * side - c * 0.14,
        seatZ = car.z + c * 0.43 * side - s * 0.14
      walk(
        {
          ...w,
          x: T.MathUtils.lerp(w.x, seatX, t),
          z: T.MathUtils.lerp(w.z, seatZ, t),
          speed: 0,
          facing: car.yaw + side * Math.sin(t * Math.PI) * 0.88,
        },
        city.elapsed,
        t,
        side,
      )
    } else if (!city.active) walk(city.walker, city.elapsed)
    crowd(p, city.elapsed)
    for (const [i,car] of city.cars.entries()) {
      const range=distance(p,car)
      const far=distant[i]
      far.visible=range>=48 && range<210
      if(far.visible){
        far.position.set(car.x,car.y-.51,car.z)
        far.rotation.y=-Math.PI/2-car.yaw
      }
      if (!models.has(car) && range<48) {
        const model = createCar(assets, car.spec)
        scene.add(model.root)
        models.set(car, model)
        model.root.traverse(shadowMaterial)
      }
      const model = models.get(car)
      if (model) {
        model.root.visible = range<48
        if (model.root.visible) model.pose(car, tr?.car === car ? open : 0)
      }
    }
    if (city.active && !tr) walk(city.walker, city.elapsed, 1, -1, models.get(p).root, p)
    for (const [meshes, actors] of [
      [traffic, city.traffic],
      [police, city.patrol],
      [[rival],[city.rival]],
    ])
      meshes.forEach((m, i) => {
        const car = actors[i]
        m.visible = !!car && distance(car, p) < 280
        if (m.visible) {
          m.position.set(car.x, 0, car.z)
          m.rotation.y = -Math.PI / 2 - car.yaw
        }
      })
    lamps.forEach((l, i) => (l.visible = (Math.floor(city.elapsed * 6) + i) % 2 === 1))
    beacon.visible = !!city.objective
    if (beacon.visible) {
      beacon.position.set(city.objective.x, (city.objective.y??0)+0.09, city.objective.z)
      beacon.scale.setScalar(city.onFootGoal ? 0.5 : 1)
      arrow.position.y = 4 + Math.sin(city.elapsed * 4) * 0.4
      arrow.rotation.y = city.elapsed * 2
    }
    return models.get(city.active)
  }
  return {
    update,
    dispose() {
      walk(null)
      for (const model of models.values()) model.dispose()
    },
  }
}
