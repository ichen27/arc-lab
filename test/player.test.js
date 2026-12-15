import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, mph } from '../src/physics.js'
import { stock, chipExample, profiles, impactShot } from '../src/impact.js'
import { swingEvents, swingFamily, swingFor, address, phaseAt } from '../src/replay/motion.js'
import { playerParts } from '../src/portrait/portrait.js'
import { packShot, unpackShot } from '../packages/physics/contract.js'
import { framesFor } from '../src/replay/unity.js'
import { CameraRig } from '../src/replay/camera.js'

test('Every full wedge uses the iron track. Only the explicit chip shortens it.', () => {
  const full = impactShot(initial, stock('8 Iron'))
  const chip = impactShot(initial, chipExample)
  assert.equal(swingFamily(chip), 'Chip')
  const top = (shot) => swingFor(shot)(swingEvents(shot).top)
  const finish = (shot) => swingFor(shot)(swingEvents(shot).finish)
  for (const club of Object.keys(profiles)) {
    const shot = impactShot(initial, stock(club))
    if (/Driver|Wood/.test(club)) {
      assert.equal(swingFamily(shot), 'Wood')
      assert.ok(top(shot).grip.y > top(full).grip.y)
      assert.ok(finish(shot).head.z > finish(full).head.z)
    } else {
      assert.equal(swingFamily(shot), 'Iron')
      assert.deepEqual(swingEvents(shot), swingEvents(full))
      assert.deepEqual(top(shot).grip, top(full).grip)
      assert.deepEqual(finish(shot).grip, finish(full).grip)
      assert.ok(finish(shot).grip.y > 1.62)
    }
  }
  assert.ok(top(chip).grip.y < 1.16)
  assert.ok(finish(chip).grip.y < 1.3)
  assert.ok(finish(chip).head.x > finish(chip).grip.x)
  assert.equal(swingFamily(impactShot(initial, { ...stock('Sand wedge'), clubSpeed: 34 })), 'Iron')
})
test('Swing study events, club length and contact velocity survive the three motions', () => {
  for (const d of [stock('3 Wood'), stock('6 Iron'), stock('Lob wedge'), chipExample]) {
    const shot = impactShot(initial, d),
      swing = swingFor(shot)
    const { top, takeaway, finish } = swingEvents(shot)
    assert.deepEqual(swing(address), swing(takeaway))
    assert.deepEqual(swing(finish), swing(finish + 2))
    assert.equal(phaseAt({ ...shot, delivery: undefined }, top, shot), 'Top of swing')
    const length = swing(0).grip.distanceTo(swing(0).hosel)
    const dt = 0.00001
    assert.ok(
      Math.abs(swing(dt).head.distanceTo(swing(-dt).head) / (2 * dt * mph) - d.clubSpeed) < 0.0001,
    )
    let last = swing(address)
    for (let t = address + 0.002; t < finish; t += 0.002) {
      const p = swing(t)
      assert.ok(Math.abs(p.grip.distanceTo(p.hosel) - length) < 1e-7)
      assert.ok(last.head.distanceTo(p.head) < 0.13)
      assert.ok(last.rotation.angleTo(p.rotation) < 0.17)
      last = p
    }
    const rig = new CameraRig()
    const frame = framesFor(shot, null, null, swing, d.chip)
    assert.equal(frame(top, rig.update(shot, top, 1.5), 41, true).chip, !!d.chip)
  }
})
test('Saved chips keep their explicit selection without altering the physical launch', () => {
  const shot = impactShot(initial, chipExample)
  const { chip, ...same } = chipExample
  assert.equal(chip, true)
  assert.deepEqual(shot.path, impactShot(initial, same).path)
  const data = packShot(shot)
  assert.equal(swingFamily(unpackShot(data)), 'Chip')
  assert.throws(
    () => unpackShot({ ...data, delivery: { ...data.delivery, club: 'Driver' } }),
    /chip/,
  )
})
test('Unity parts have local pivots, both limbs and the expected shirt sections', () => {
  const rig = playerParts()
  const names = new Set(rig.children.map((t) => t.name))
  assert.equal(names.size, 15)
  for (const side of ['Lead', 'Trail'])
    for (const part of ['Thigh', 'Shin', 'Shoe', 'Arm', 'Forearm', 'Hand'])
      assert.ok(names.has(side + part))
  assert.ok(names.has('Head') && names.has('Belt'))
  const shirt = rig.getObjectByName('Shirt').children[0].geometry
  assert.equal(shirt.attributes.position.count, 19 * 56)
})
