import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import { MeshoptSimplifier } from 'meshoptimizer'
import { MathUtils, Matrix4 } from 'three'

// The source is the unrigged, upright 07 driver in a relaxed A pose, facing +Z.
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
  'draco3d.encoder': await draco.createEncoderModule(),
})
const doc = await io.read(process.argv[2])
const root = doc.getRoot(), buffer = root.listBuffers()[0], model = root.listNodes()[0]
const mesh = model.getMesh().listPrimitives()[0], positions = mesh.getAttribute('POSITION')
await MeshoptSimplifier.ready
const [indices, error] = MeshoptSimplifier.simplify(mesh.getIndices().getArray(), positions.getArray(), 3, 160000 * 3, 0.001)
const [remap, count] = MeshoptSimplifier.compactMesh(indices)
mesh.getIndices().setArray(indices)
for (const attr of mesh.listAttributes()) {
  const old = attr.getArray(), size = attr.getElementSize(), data = new Float32Array(count * size)
  for (let i = 0; i < remap.length; i++) {
    if (remap[i] === 0xffffffff) continue
    for (let j = 0; j < size; j++) data[remap[i] * size + j] = old[i * size + j]
  }
  attr.setArray(data)
}
console.log(`${count} vertices, ${indices.length / 3} triangles, relative error ${error}`)
const skin = doc.createSkin('Driver'), inverse = [], bones = []
function joint(name, parent, x, y, z) {
  const node = doc.createNode(name), origin = [x, y, z]
  if (parent === null) root.listScenes()[0].addChild(node.setTranslation(origin))
  else bones[parent].node.addChild(node.setTranslation(origin.map((v, i) => v - bones[parent].origin[i])))
  skin.addJoint(node)
  inverse.push(...new Matrix4().makeTranslation(-x, -y, -z).elements)
  return bones.push({ node, origin }) - 1
}
const hip = joint('Hip', null, 0, 0.92, 0)
const spine = joint('Spine', hip, 0, 1.045, 0)
const head = joint('Head', spine, 0, 1.515, -0.025)
const limbs = [-1, 1].map(s => {
  const side = s < 0 ? 'Left' : 'Right'
  const arm = joint(side+'Arm', spine, s * 0.207, 1.41, 0.006)
  const elbow = joint(side+'Elbow', arm, s * 0.312, 1.135, -0.027)
  const leg = joint(side+'Leg', hip, s * 0.092, 0.902, -0.02)
  const knee = joint(side+'Knee', leg, s * 0.129, 0.49, -0.008)
  const foot = joint(side+'Foot', knee, s * 0.162, 0.107, 0)
  return { arm, elbow, leg, knee, foot }
})
function attribute(type, array) {
  return doc.createAccessor().setBuffer(buffer).setType(type).setArray(array)
}
skin.setSkeleton(bones[hip].node).setInverseBindMatrices(attribute('MAT4', new Float32Array(inverse)))
model.setName('Driver').setSkin(skin)
const ids = new Uint16Array(4 * count), weights = new Float32Array(4 * count)
const p = positions.getArray(), n = mesh.getAttribute('NORMAL').getArray(), smooth = MathUtils.smoothstep
const scale = 1.8 / positions.getMax([])[1]
for (let i = 0; i < count; i++) {
  const k = i * 3
  p[k] *= -scale
  p[k+1] *= scale
  p[k+2] = -p[k+2] * scale - 0.031
  n[k] *= -1
  n[k+2] *= -1
  const x = Math.abs(p[k]), y = p[k+1], { arm, elbow, leg, knee, foot } = limbs[Number(p[k] > 0)]
  function blend(a, b, t) {
    ids[4*i] = a
    ids[4*i+1] = b
    weights[4*i] = 1-t
    weights[4*i+1] = t
  }
  // Follow the gap between gloves and hips up to the armpit, then blend across the shoulder.
  if (y >= 1.21 && x > 0.15) {
    const shoulder = smooth(y, 1.23, 1.42)
    blend(spine, arm, smooth(x, 0.171 - 0.016 * shoulder, 0.231 + 0.057 * shoulder))
  } else if (y > 0.73 && x > 0.21 + 0.16 * (1.21 - y)) blend(elbow, arm, smooth(y, 1.063, 1.21))
  else if (y > 1.37) blend(spine, head, smooth(y, 1.514, 1.58))
  else if (y > 0.97) blend(hip, spine, smooth(y, 0.97, 1.12))
  else if (y > 0.68) blend(leg, hip, smooth(y, 0.772, 0.97))
  else if (y > 0.29) blend(knee, leg, smooth(y, 0.403, 0.58))
  else blend(foot, knee, smooth(y, 0.085, 0.183))
}
mesh.setAttribute('JOINTS_0', attribute('VEC4', ids)).setAttribute('WEIGHTS_0', attribute('VEC4', weights))
doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({quantizePosition:15,quantizeNormal:12,quantizeTexcoord:15})
await io.write('src/assets/driver.glb', doc)
