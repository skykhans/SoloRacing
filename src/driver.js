import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const { sin, cos, PI } = Math
export function driver(scene, assets) {
  const root = clone(assets.driver)
  const mesh = root.getObjectByName('Driver')
  const bone = name => mesh.skeleton.getBoneByName(name)
  const hip = bone('Hip'), spine = bone('Spine'), head = bone('Head')
  const limbs = ['Left', 'Right'].map((side, i) => ({
    s: i ? 1 : -1,
    arm: bone(side + 'Arm'), elbow: bone(side + 'Elbow'),
    leg: bone(side + 'Leg'), knee: bone(side + 'Knee'), foot: bone(side + 'Foot'),
  }))
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  const shade = new T.Mesh(
    new T.PlaneGeometry(1.04, 0.67),
    new T.MeshBasicMaterial({ map: assets.shadow, transparent: true, depthWrite: false }),
  )
  shade.rotation.x = -PI / 2
  shade.position.y = 0.012
  root.add(shade)
  scene.add(root)
  return (p, time, seated = 0, side = 0, parent = scene, car) => {
    if (root.parent !== parent) parent.add(root)
    root.visible = !!p
    if (!p) return
    shade.visible = seated < 0.28
    if (car) {
      root.position.set(-0.437, car.spec.id === 3 ? -0.068 : 0.012, 0.16)
      root.rotation.y = 0
    } else {
      root.position.set(p.x, p.y-.882, p.z)
      root.rotation.y = -PI / 2 - p.facing
    }
    const stride = car ? 0 : Math.min(1, p.speed * 0.17),
      swing = sin(p.stride) * stride,
      idle = 1 - stride
    hip.position.y = 0.92 - 0.554 * seated + stride * (0.053 * Math.cos(2 * p.stride) - 0.046)
    hip.position.x = idle * 0.012 + stride * 0.017 * cos(p.stride)
    spine.rotation.set(
      -0.48 * Math.sin(seated * PI) - 0.18 * stride + 0.012 * sin(time * 2),
      swing * 0.16,
      -0.014 * idle,
    )
    head.rotation.y = -0.12 * idle + 0.06 * sin(time * 1.3) - swing * 0.11
    for (const { s, arm, elbow, leg, knee, foot } of limbs) {
      arm.rotation.x = -s * swing * 0.69 - 0.22 - stride * 0.2 - 0.072 * s * idle
      arm.rotation.z = s * (-0.228 + stride * 0.061)
      elbow.rotation.x = 0.24 + 0.65 * stride + 0.12 * s * swing + 0.11 * s * idle
      leg.rotation.x = s * swing * 0.72 + 0.2 * stride + idle * (0.074 + 0.107 * s)
      leg.rotation.z = s * (-0.016 - 0.045 * stride)
      knee.rotation.x = -0.1 - stride * (0.17 + Math.max(0, s * cos(p.stride)) * 1.13)
      arm.rotation.x += seated * 0.83 + Math.sin(seated * PI) * (s === side ? 0.86 : 0.23)
      if (car) {
        arm.rotation.x = 1.08 - s * car.steer
        elbow.rotation.x = 0.56
        arm.rotation.z = -0.36 * s
      }
      leg.rotation.x += 1.37 * seated
      knee.rotation.x -= 1.16 * seated
      foot.rotation.y = -s * 0.13 * idle
      foot.rotation.x = -leg.rotation.x - knee.rotation.x - 0.49 * stride * Math.max(0, -s * swing)
    }
  }
}
