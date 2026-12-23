import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balls, createShot, golfWithAero, simulateShot } from '../packages/physics/engine.js'
import { clubContact, dot, cross, profiles } from '../packages/physics/equipment.js'
import { materials, collide } from '../packages/physics/contact.js'
import { stock } from '../src/impact.js'

// Synthetic head in a face-aligned principal frame. These are test inputs.
const head = { massKg: 0.2, depthM: 0.03, inertiaKgM2: [3e-4, 3.4e-4, 4.8e-4] }
const size = (a) => Math.hypot(...a)
const scale = (a, k) => a.map((x) => x * k)
const add = (a, b, k = 1) => a.map((x, i) => x + k * b[i])
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)

test('Eccentric impulses conserve linear and angular momentum and satisfy contact constraints', () => {
  let stick = 0,
    slide = 0
  for (const club of Object.keys(profiles))
    for (const side of [-21, 0, 21])
      for (const height of [-9, 0, 9])
        for (const ball of Object.values(balls)) {
          const delivery = { ...stock(club), face: 7, path: -2, side, height }
          const shot = createShot({ ball, delivery, head })
          const {
            normal: n,
            velocity: u,
            massKg: M,
            rotation: { toe: t, armM, inertiaKgM2: I },
            material,
          } = shot.properties.club
          const {
            targetVelocity: v,
            targetOmega: w,
            targetRotationJ,
            impulse: j,
            outgoing: b,
            omegaOut: s,
            restitution: e,
            afterJ,
            beforeJ,
          } = shot.events[0]
          const { massKg: m, radiusM: r, inertiaFactor: k } = ball
          const axes = [n, t, cross(n, t)]
          const arm = axes.reduce((a, x, i) => add(a, x, armM[i]), [0, 0, 0])
          const l = axes.reduce((a, x, i) => add(a, x, I[i] * dot(w, x)), [0, 0, 0])
          close(size(add(scale(add(u, v, -1), M), b, -m)), 0)
          close(size(add(l, cross(arm, j))), 0)
          close(size(add(scale(s, k * m * r * r), cross(n, j), r)), 0)
          close(targetRotationJ, dot(w, l) / 2)
          close(2 * afterJ, m * dot(b, b) + k * m * r * r * dot(s, s) + M * dot(v, v) + dot(w, l))
          assert.ok(afterJ <= beforeJ)
          const delta = add(add(b, cross(s, n), -r), add(v, cross(w, arm)), -1)
          close(dot(delta, n), e * dot(u, n))
          const normal = dot(n, j),
            friction = size(add(j, n, -normal))
          const limit = normal * Math.sqrt(material.friction * ball.material.friction)
          assert.ok(normal > 0 && friction <= limit + 1e-12)
          if (friction < limit - 1e-10) {
            stick++
            close(size(cross(delta, n)), 0)
          } else slide++
        }
  assert.ok(stick > 0 && slide > 0)
})
test('Mirrored strikes reverse horizontal gear effect and vertical position changes spin', () => {
  const shot = (side, height) =>
    createShot({ delivery: { ...stock('Driver'), side, height }, head })
  const toe = shot(20, 0),
    heel = shot(-20, 0)
  close(toe.initial.axis, -heel.initial.axis)
  close(toe.initial.direction, -heel.initial.direction)
  close(toe.initial.speed, heel.initial.speed)
  assert.ok(toe.initial.axis < 0 && toe.initial.direction > 0)
  assert.ok(shot(0, 10).initial.spin < shot(0, -10).initial.spin)
  const standard = createShot({ delivery: { ...stock('Driver'), side: 20 } })
  assert.equal(standard.events[0].targetOmega, undefined)
  assert.ok(standard.properties.club.massKg < profiles.Driver[0])
})
test('A nearly elastic off-center impact cannot manufacture kinetic energy', () => {
  const elastic = { ...materials.cover, restitution: 1, ratePerMps: 0 }
  const delivery = {
    ...stock('Driver'),
    clubSpeed: 100,
    dynamicLoft: 8,
    attack: 8,
    face: 0.5,
    side: 30,
  }
  const shot = createShot({
    delivery,
    head,
    ball: { ...balls.golf, material: elastic },
    faceMaterial: elastic,
  })
  const hit = shot.events[0]
  assert.equal(hit.requestedRestitution, 1)
  assert.ok(hit.restitution < 1 && hit.restitution > 0.99)
  assert.ok(hit.afterJ <= hit.beforeJ)
  close(hit.afterJ, hit.beforeJ)
  const slick = createShot({ delivery, head, faceMaterial: { ...elastic, friction: 0 } })
  close(size(cross(slick.events[0].impulse, slick.events[0].normal)), 0)
})
test('The same impossible mass distribution fails at both boundaries', () => {
  const delivery = stock('Driver'),
    bad = [1e-4, 1e-4, 4e-4]
  for (const arg of [
    null,
    {},
    { ...head, depthM: -1 },
    { ...head, massKg: 0 },
    { ...head, inertiaKgM2: bad },
  ])
    assert.throws(() => createShot({ delivery, head: arg }), RangeError)
  const face = clubContact(delivery, head)
  face.rotation.inertiaKgM2 = bad
  const state = { time: 0, position: [0, 0, 0], velocity: [0, 0, 0], omega: [0, 0, 0] }
  assert.throws(
    () => collide(balls.golf, state, { ...face, material: materials.titanium }),
    /rotation frame/,
  )
  assert.throws(() => createShot({ launch: {}, head }), /require a delivery/)
})
test('A golf coefficient file can change only air response', () => {
  const raw = { dragBase: 0.26, dragSlow: 0.08, dragSpin: 0.15, liftSpin: 1.3, liftLimit: 3 }
  const ball = golfWithAero(raw)
  const delivery = stock('7 Iron')
  const a = simulateShot({ delivery }),
    b = simulateShot({ delivery, ball })
  assert.deepEqual(a.launch, b.launch)
  assert.deepEqual(a.events[0], b.events[0])
  assert.notEqual(a.summary.carryM, b.summary.carryM)
  assert.deepEqual(ball, { ...balls.golf, aero: { ...balls.golf.aero, ...raw } })
  for (const obj of [
    null,
    [],
    {},
    { ...raw, spin: 1 },
    { ...raw, liftLimit: Infinity },
    { ...raw, dragBase: -1 },
    { ...raw, dragSpin: 2.1 },
    { ...raw, liftSpin: '2' },
  ])
    assert.throws(() => golfWithAero(obj), /Invalid golf calibration/)
})
