import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { portrait } from '../src/portrait/portrait.js'
import { CameraRig } from '../src/replay/camera.js'
import { portraitFrame } from '../src/replay/unity.js'
import { address, phaseAt, swingFor, swingEvents } from '../src/replay/motion.js'
import { initial } from '../src/physics.js'
import { impactShot, stock } from '../src/impact.js'

test('The full-body sculpture and exported GLB have no rig or playback track', () => {
  const model = portrait()
  model.updateMatrixWorld()
  assert.deepEqual(model.animations, [])
  model.traverse((node) => assert.ok(!node.isBone && !node.isSkinnedMesh))
  for (const name of ['Lead shoe', 'Trail shoe']) {
    const bounds = new Box3().setFromObject(model.getObjectByName(name), true)
    assert.ok(Math.abs(bounds.min.y) < 0.0001)
  }
  const data = readFileSync(new URL('../examples/woods-2019.glb', import.meta.url))
  assert.equal(data.toString('ascii', 0, 4), 'glTF')
  assert.equal(data.readUInt32LE(8), data.length)
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  assert.ok(json.meshes.length > 50)
  assert.equal(json.animations, undefined)
  assert.equal(json.skins, undefined)
})
test('Portrait cameras need no shot and send only eye, target and field of view', () => {
  const rig = new CameraRig()
  for (const mode of ['Portrait', 'Rear', 'Face']) {
    rig.select(mode)
    for (const aspect of [0.72, 1.72, 3]) {
      const frame = portraitFrame(rig.update(null, 0, aspect), 41)
      assert.deepEqual(Object.keys(frame), ['portrait', 'eye', 'aim', 'fov'])
      assert.equal(frame.portrait, true)
      assert.deepEqual(frame, portraitFrame(rig.update(null, 18, aspect), 41))
      assert.ok(frame.eye.every(Number.isFinite))
      if (mode === 'Face') continue
      const camera = new PerspectiveCamera(41, aspect, 0.025, 2100)
      camera.position.copy(rig.eye)
      camera.lookAt(rig.aim)
      camera.updateMatrixWorld()
      const root = portrait()
      root.updateMatrixWorld()
      root.traverse((node) => {
        if (!node.isMesh) return
        const attr = node.geometry.attributes.position
        const point = new Vector3()
        for (let i = 0; i < attr.count; i++) {
          point.fromBufferAttribute(attr, i).applyMatrix4(node.matrixWorld)
          point.set(point.z, point.y, -point.x).project(camera)
          assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1, mode + ' ' + point.toArray())
        }
      })
    }
  }
})
test('Compact iron motion has separate transition, fixed strike and a held finish', () => {
  for (const club of ['6 Iron', '7 Iron', '8 Iron']) {
    const shot = impactShot(initial, stock(club))
    const before = JSON.stringify(shot)
    const { takeaway, top, finish } = swingEvents(shot)
    const motion = swingFor(shot)
    assert.deepEqual(motion(address), motion(takeaway))
    assert.equal(phaseAt(shot, takeaway), 'Backswing')
    assert.equal(phaseAt(shot, top), 'Top of swing')
    assert.equal(phaseAt(shot, top + 0.015), 'Downswing')
    assert.ok(motion(top - 0.06).hips < motion(top).hips)
    assert.ok(motion(top - 0.06).chest > motion(top).chest)
    assert.ok(motion(top).grip.y > 1.6)
    assert.ok(motion(0).hips > motion(0).chest)
    assert.deepEqual(motion(finish), motion(finish + 2))
    assert.ok(motion(finish).head.y > motion(finish).grip.y)
    const rig = new CameraRig()
    rig.reset('Line')
    rig.update(shot, top, 1.5)
    assert.ok(Math.abs(rig.aim.z - rig.eye.z) < 1e-10)
    assert.equal(rig.aim.y, rig.eye.y)
    assert.equal(JSON.stringify(shot), before)
  }
})
