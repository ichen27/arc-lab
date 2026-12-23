import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShot, golfStudy } from '../packages/physics/engine.js'
import { unit, dot, cross } from '../packages/physics/equipment.js'
import { stock } from '../src/impact.js'

const iron = {
  depthM: 0.006,
  centerToeM: 0,
  centerUpM: 0,
  inertiaKgM2: [0.0003, 0.00015, 0.00034],
  normalResponse: { restitution: 0.87, ratePerMps: 0.002 },
}
const alignment = { faceDeg: 0.1, loftDeg: -0.2, faceDegPerMm: -0.02, loftDegPerMm: 0.03 }
const normalLoss = {
  spinLoftOffsetDeg: 0,
  maxDeficitDeg: 15,
  lossPerDeg: 0.004,
  highStartMm: 3,
  highSpanMm: 10,
  highLossPerDegMm: 0.001,
  sideLossPerMm2: 0.0002,
  attackReferenceDeg: -3,
  lossPerAttackDeg: 0.002,
  minRestitution: 0.5,
}
const tangent = { toe: -0.3, up: 0.1, upPerMm: -0.01 }
const delivery = {
  ...stock('7 Iron'),
  dynamicLoft: 19,
  attack: -2,
  face: 2,
  path: -1,
  side: 10,
  height: 7,
}
const options = (strike, d = delivery) =>
  golfStudy({ delivery: d }, { impact: { iron: { ...iron, strike } } })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)

test('A strike changes the effective normal, local toe and pair response only', () => {
  const before = structuredClone({ delivery, iron })
  const o = options({ alignment, normalLoss, tangent })
  close(o.faceMaterial.normalResponse.restitution, 0.87 - 4 * (0.004 + 4 * 0.001) - 0.02 - 0.002)
  const {
    properties: { club },
    events: [hit],
  } = createShot(o)
  close(dot(club.normal, unit(1.9, 19.01)), 1)
  close(dot(club.normal, club.rotation.toe), 0)
  close(
    hit.restitution,
    o.faceMaterial.normalResponse.restitution / (1 + 0.002 * dot(club.velocity, club.normal)),
  )
  assert.deepEqual({ delivery, iron }, before)
  assert.throws(
    () => createShot(options({ alignment }, { ...delivery, face: 20.01 })),
    /delivery inputs/,
  )
})
test('Both slip targets hold below the friction limit and the zero law is exact', () => {
  const plain = createShot(golfStudy({ delivery }, { impact: { iron } }))
  const neutral = createShot(options({ tangent: { toe: 0, up: 0, upPerMm: 0 } }))
  assert.deepEqual(plain.events, neutral.events)
  const shot = createShot(options({ tangent }))
  const {
    velocity: vel,
    normal: n,
    rotation: { toe, armM },
    massKg: M,
  } = shot.properties.club
  const { radiusM: r, massKg: m } = shot.properties.ball
  const {
    outgoing: b,
    omegaOut: spin,
    targetVelocity: v,
    targetOmega: w,
    afterJ,
    beforeJ,
  } = shot.events[0]
  const up = cross(n, toe)
  const arm = n.map((x, i) => x * armM[0] + toe[i] * armM[1] + up[i] * armM[2])
  const slip = b.map((x, i) => x - r * cross(spin, n)[i] - v[i] - cross(w, arm)[i])
  close(dot(slip, toe), tangent.toe * dot(vel, toe))
  close(dot(slip, up), 0.03 * dot(vel, up))
  vel.forEach((x, i) => close(M * x, m * b[i] + M * v[i]))
  assert.ok(afterJ <= beforeJ)
})
test('Strike respects the friction cone, restitution limits and passivity through the envelope', () => {
  for (const height of [-10, 0, 10])
    for (const side of [-24, 0, 24])
      for (const dynamicLoft of [6, 30, 64]) {
        const shot = createShot(
          options({ normalLoss, alignment, tangent }, { ...delivery, height, side, dynamicLoft }),
        )
        const { normal: n, material } = shot.properties.club
        const { impulse: j, beforeJ, afterJ } = shot.events[0]
        const jn = dot(j, n)
        const pair = material.normalResponse
        assert.ok(pair.restitution >= 0.5 && pair.restitution <= 1)
        assert.ok(afterJ <= beforeJ + 1e-10)
        assert.ok(
          Math.hypot(...cross(j, n)) <=
            jn * Math.sqrt(material.friction * shot.properties.ball.material.friction) + 1e-10,
        )
      }
})
test('Reject invalid strike laws even on unused families and reject extra outcome terms', () => {
  for (const strike of [
    null,
    {},
    { alignment: null },
    { tangent: { ...tangent, up: 1.1 } },
    { normalLoss: { ...normalLoss, minRestitution: 0.95 } },
    { normalLoss: { ...normalLoss, lossPerDeg: -0.1 } },
    { tangent: { ...tangent, axis: 0 } },
    { alignment: { ...alignment, loftDeg: NaN } },
    { spin: 1 },
  ]) {
    assert.throws(() => options(strike, stock('Driver')), RangeError)
  }
  const { normalResponse, ...shape } = iron
  assert.throws(
    () =>
      golfStudy(
        { delivery },
        { impact: { iron: { ...shape, stiffnessNPerM: 1e6, strike: { alignment } } } },
      ),
    RangeError,
  )
})

test('Passivity scales directional slip even when zero normal rebound alone would add energy', () => {
  const extreme = {
    ...iron,
    depthM: 0.06,
    centerUpM: -0.01,
    inertiaKgM2: [0.00005, 0.00005, 0.00005],
    strike: { tangent: { toe: 0, up: -1, upPerMm: 0 } },
  }
  const d = {
    ...delivery,
    clubSpeed: 80,
    face: 0,
    path: 0,
    dynamicLoft: 65,
    attack: -10,
    side: 0,
    height: 10,
  }
  for (const restitution of [0, 0.87]) {
    const profile = { ...extreme, normalResponse: { restitution, ratePerMps: 0.002 } }
    const {
      events: [hit],
    } = createShot(golfStudy({ delivery: d }, { impact: { iron: profile } }))
    assert.ok(hit.afterJ <= hit.beforeJ)
    assert.ok(hit.tangentScale > 0 && hit.tangentScale < 1)
    close(hit.restitution, hit.requestedRestitution * hit.tangentScale)
  }
})
