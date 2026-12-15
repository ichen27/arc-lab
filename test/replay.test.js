import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { initial, simulate, sample, ballRadius, mph, rad } from '../src/physics.js'
import { example, impactShot, profiles, stock } from '../src/impact.js'
import { address, phaseAt, swingFor, ballAt } from '../src/replay/motion.js'
import { CameraRig } from '../src/replay/camera.js'

const close = (a, b, e = 1e-7) => assert.ok(Math.abs(a - b) < e, a + ' and ' + b)
const shot = impactShot(initial, example)
test('The replay runs on the original shot clock from address to rest', () => {
  const tee = ballAt(shot, 0)
  assert.deepEqual(tee.toArray(), [0, ballRadius, 0])
  for (const t of [address, -1.13, -0.1, 0]) assert.deepEqual(ballAt(shot, t), tee)
  for (const [t, label] of [
    [address, 'Address'],
    [-0.68, 'Backswing'],
    [-0.08, 'Downswing'],
    [0, 'Impact'],
    [0.14, 'Flight'],
    [shot.apex.t, 'Apex'],
    [shot.hang, 'Landing'],
    [shot.end.t, 'Rest'],
  ]) {
    assert.equal(phaseAt(shot, t), label)
  }
  for (const engine of ['Dimple', 'Cannon']) {
    const s = simulate({ ...initial, engine, direction: 3, axis: -9 })
    for (const t of [0.008, 0.057, 1.57, s.apex.t, s.hang, s.hang + 0.13, s.end.t]) {
      const q = sample(s.path, t)
      assert.deepEqual(ballAt(s, t).toArray(), [q.x, q.z + ballRadius, q.y])
    }
  }
})

test('The animated face touches the specified point at impact and honors delivery velocity', () => {
  for (const delivery of [
    example,
    ...Object.keys(profiles).map(stock),
    { ...example, face: -3, path: 5, attack: -12, side: 21, height: 9 },
    { ...example, face: 5, side: -16, height: -7 },
  ]) {
    const s = impactShot(initial, delivery)
    const pose = swingFor(s)
    const p = pose(0)
    const contact = p.head
      .clone()
      .addScaledVector(p.toe, delivery.side / 1000)
      .addScaledVector(p.high, delivery.height / 1000)
    close(contact.distanceTo(ballAt(s, 0)), ballRadius)
    close(contact.clone().addScaledVector(p.normal, ballRadius).distanceTo(ballAt(s, 0)), 0)
    close(Math.asin(p.normal.y) / rad, delivery.dynamicLoft)
    close(Math.atan2(p.normal.z, p.normal.x) / rad, delivery.face)
    const dt = 0.00001
    const velocity = pose(dt)
      .head.sub(pose(-dt).head)
      .divideScalar(dt * 2)
    close(velocity.length() / mph, delivery.clubSpeed, 1e-4)
    close(Math.asin(velocity.y / velocity.length()) / rad, delivery.attack, 1e-4)
    close(Math.atan2(velocity.z, velocity.x) / rad, delivery.path, 1e-4)
  }
})
test('A rigid club and reversible swing also work with direct ball inputs', () => {
  for (const s of [shot, simulate(initial), simulate({ ...initial, speed: 10, loft: 50 })]) {
    const motion = swingFor(s)
    const length = motion(0).grip.distanceTo(motion(0).hosel)
    const frozen = motion(-0.09)
    for (let i = 0; i <= 300; i++) {
      const p = motion(address + 0.01 * i)
      close(p.grip.distanceTo(p.hosel), length)
      close(p.normal.dot(p.toe), 0)
      close(p.normal.length(), 1)
      close(p.shaft.length(), 1)
    }
    assert.deepEqual(motion(-0.09), frozen)
  }
})

test('Automatic framing is deterministic, above ground and independent of playback order', () => {
  const before = JSON.stringify(shot)
  for (const mode of ['Tee', 'Follow', 'Golfer', 'Ball']) {
    const cam = new CameraRig()
    cam.reset(mode)
    cam.update(shot, shot.apex.t, 1.6)
    const original = cam.eye.clone()
    for (let i = 0; i < 300; i++) {
      const t = address + (i * (shot.end.t - address)) / 299
      cam.update(shot, t, 1.6)
      assert.ok(cam.eye.y > 0 && cam.eye.distanceTo(cam.aim) > 0.08)
      if (mode === 'Ball' || (mode === 'Follow' && t > 0.4))
        close(cam.aim.distanceTo(ballAt(shot, t)), 0)
      if (mode === 'Tee' || mode === 'Golfer') close(cam.eye.distanceTo(original), 0)
    }
    cam.update(shot, shot.apex.t, 1.6)
    close(cam.eye.distanceTo(original), 0)
    cam.dolly(-7)
    cam.turn(1.1, -1.3)
    cam.update(shot, 0, 1)
    assert.ok(cam.eye.y > 0)
    cam.reset()
    cam.update(shot, shot.apex.t, 1.6)
    close(cam.eye.distanceTo(original), 0)
  }
  assert.equal(JSON.stringify(shot), before)
})

test('Free roam keeps its position through seeks and can lock aim while translating', () => {
  const rig = new CameraRig().update(shot, 0, 1.6)
  const original = rig.eye.clone()
  rig.select('Free')
  rig.update(shot, 2, 1.6)
  close(original.distanceTo(rig.eye), 0)
  rig.move(1, 0, 0, 8)
  close(original.distanceTo(rig.eye), 8)
  rig.lock = true
  for (const t of [shot.hang, shot.end.t, 0, 2.3]) {
    rig.move(0, 1, 0, 0.6)
    rig.update(shot, t, 1.6)
    const actual = new Vector3().subVectors(rig.aim, rig.eye).normalize()
    const target = ballAt(shot, t).sub(rig.eye).normalize()
    close(actual.dot(target), 1)
  }
  rig.turn(0.2, 0.05)
  assert.equal(rig.lock, false)
  rig.move(0, -1, 0, 1e4)
  assert.ok(rig.eye.y > 0)
})
