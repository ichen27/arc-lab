import { test } from 'node:test'
import assert from 'node:assert/strict'
import { materials, collide } from '../packages/physics/contact.js'
import { dot, cross } from '../packages/physics/equipment.js'
import { balls, golfStudy, simulateShot } from '../packages/physics/engine.js'
import { stock } from '../src/impact.js'

const delivery = stock('7 Iron')
const tee = {
  restitution: 0.4,
  ratePerMps: 0.025,
  rollLossPerMps: 0.02,
  friction: 0.4,
  tangentialRestitution: 0.15,
  slipLossPerMps: 0.02,
  pitchPerMps: 0.01,
}
const normal = [0, 0, 1]
const ball = balls.golf
const dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
const scale = (a, k) => a.map((x) => x * k)
function bounce(velocity, omega, p = tee, n = normal) {
  const state = { time: 0, position: [0, 0, 0], velocity, omega }
  const { surface: material } = golfStudy({ delivery }, { tee: p })
  return collide(ball, state, { normal: n, material })
}

test('A stationary tee pair has a passive response through both friction regimes', () => {
  for (const down of [0.001, 1, 10, 25, 40])
    for (const forward of [0, 0.2, 12, 42])
      for (const backspin of [-600, -100, 0, 100, 1200]) {
        const v = [forward, 0.7, -down],
          w = [-45, -backspin, 4]
        const hit = bounce(v, w)
        const { state, afterJ, beforeJ, impulse, contactNormal: n } = hit
        assert.ok(afterJ <= beforeJ + 1e-10 && afterJ >= 0)
        assert.ok(state.velocity[2] >= 0)
        assert.ok(Math.abs(dot(n, n) - 1) < 1e-12)
        assert.ok(
          dist(
            scale(
              state.velocity.map((x, i) => x - v[i]),
              ball.massKg,
            ),
            impulse,
          ) < 1e-10,
        )
        const point = impulse.map((x, i) => x - hit.shearImpulse[i] - hit.supportImpulse[i])
        assert.ok(Math.hypot(...cross(point, n)) <= tee.friction * dot(point, n) + 1e-10)
        const rotate = ([x, y, z]) => [z, x, y]
        const tilted = bounce(rotate(v), rotate(w), tee, rotate(normal))
        assert.ok(dist(tilted.state.velocity, rotate(state.velocity)) < 1e-10)
        assert.ok(dist(tilted.state.omega, rotate(state.omega)) < 1e-9)
      }
})

test('Vertical drops and signed slip obey the prescribed normal and tangential limits', () => {
  const hit = bounce([0, 0, -20], [0, 0, 0])
  assert.ok(
    Math.abs(hit.state.velocity[2] - (20 * tee.restitution) / (1 + (20 * tee.ratePerMps) ** 2)) <
      1e-12,
  )
  const p = { ...tee, pitchPerMps: 0, rollLossPerMps: 0, slipLossPerMps: 0, friction: 1 }
  for (const rim of [1, 5, 9]) {
    const { state } = bounce([5, 0, -20], [0, rim / ball.radiusM, 0], p)
    const slip = state.velocity[0] - state.omega[1] * ball.radiusM
    assert.ok(Math.abs(slip + p.tangentialRestitution * (5 - rim)) < 1e-12)
  }
  const slick = bounce([30, 0, -1], [0, -240, 0], { ...p, friction: 0 })
  assert.ok(Math.abs(slick.state.velocity[0] - 30) < 1e-12)
  assert.ok(Math.abs(slick.state.omega[1] + 240) < 1e-10)
})
test('The tee substitution changes only contact and later motion', () => {
  const base = simulateShot({ delivery }),
    study = simulateShot(golfStudy({ delivery }, { tee }))
  assert.deepEqual(base.launch, study.launch)
  assert.deepEqual(base.events[0], study.events[0])
  for (const key of ['time', 'position', 'incoming', 'omegaIn'])
    assert.deepEqual(base.events[1][key], study.events[1][key])
  assert.notDeepEqual(base.events[1].outgoing, study.events[1].outgoing)
  assert.equal(study.summary.carryM, base.summary.carryM)
  assert.equal(materials.fairway.teeResponse, undefined)
})
test('Study settings reject incompatible inputs and extra terms', () => {
  for (const q of [
    null,
    {},
    { launch: 1 },
    { tee: undefined },
    { tee: null },
    { tee: { ...tee, spin: 2 } },
    { tee: { ...tee, pitchPerMps: -1 } },
    { tee: { ...tee, friction: NaN } },
    { tee: { ...tee, tangentialRestitution: 1.1 } },
  ])
    assert.throws(() => golfStudy({ delivery }, q), RangeError)
  for (const q of [
    { ball: 'foam' },
    { surface: 'green' },
    { head: {} },
    { faceMaterial: 'wood' },
    { launch: {} },
  ])
    assert.throws(() => golfStudy({ delivery, ...q }, { tee }), RangeError)
  assert.throws(() => golfStudy({ launch: {} }, { impact: { wood: {} } }), RangeError)
})

test('Extra shear depends on slip and compression, with exact zero parity', () => {
  const flat = { ...tee, pitchPerMps: 0, friction: 0 }
  const damped = { ...flat, shearPerMps2: 0.002 }
  const v = [12, 0, -15]
  const w = [0, -4 / ball.radiusM, 0]
  const control = bounce(v, w, flat)
  assert.deepEqual(control, bounce(v, w, { ...flat, shearPerMps2: 0 }))
  const hit = bounce(v, w, damped)
  const factor = Math.exp(-0.002 * 16 * 15)
  assert.ok(Math.abs(hit.state.velocity[0] - control.state.velocity[0] * factor) < 1e-12)
  assert.equal(hit.state.velocity[2], control.state.velocity[2])
  assert.ok(hit.afterJ < control.afterJ)
  const rolling = [0, 12 / ball.radiusM, 0]
  assert.deepEqual(bounce(v, rolling, damped), bounce(v, rolling, flat))
  for (const shearPerMps2 of [null, undefined, -1, 0.0051, NaN, '0'])
    assert.throws(() => bounce(v, w, { ...flat, shearPerMps2 }), RangeError)
})
