import assert from 'node:assert/strict'
import { test } from 'node:test'
import { balls, createShot, simulateShot, golfStudy } from '../packages/physics/engine.js'
import { profiles, dot } from '../packages/physics/equipment.js'
import { stock } from '../src/impact.js'
import { studyOptions, editorDefaults } from '../src/material-shot.js'

// Synthetic properties exercise the physical interfaces without fitting data.
const ballProperties = {
  massKg: 0.0457,
  radiusM: 0.0214,
  inertiaFactor: 0.38,
  friction: 0.4,
  stiffnessNPerM: 1.8e6,
  restitution: 0.89,
  ratePerMps: 0.003,
}
const delivery = { ...stock('7 Iron'), side: 12, height: 3 }
const iron = {
  depthM: 0.004,
  centerToeM: 0,
  centerUpM: 0,
  inertiaKgM2: [0.0003, 0.00016, 0.00031],
  stiffnessNPerM: 3e7,
}
const custom = { ...iron, massKg: 0.253, friction: 0.12, stiffnessNPerM: 1.2e7 }
const impact = { iron, byClub: { '7 Iron': custom } }
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} != ${y}`)

test('Exact equipment overrides one full head while all other clubs keep their family or default', () => {
  const prior = structuredClone({ ballProperties, impact, delivery })
  const o = golfStudy({ delivery }, { ballProperties, impact })
  assert.equal(o.head.massKg, custom.massKg)
  assert.equal(o.faceMaterial.friction, custom.friction)
  assert.equal(o.faceMaterial.stiffnessNPerM, custom.stiffnessNPerM)
  assert.equal(o.ball.material.stiffnessNPerM, ballProperties.stiffnessNPerM)
  assert.equal(o.ball.radiusM, ballProperties.radiusM)
  const sim = createShot(o)
  assert.equal(sim.properties.club.massKg, custom.massKg)
  const other = stock('4 Iron')
  assert.equal(
    createShot(golfStudy({ delivery: other }, { impact })).properties.club.massKg,
    profiles['4 Iron'][0],
  )
  const wood = { delivery: stock('Driver') }
  assert.deepEqual(createShot(golfStudy(wood, { impact })).events, createShot(wood).events)
  assert.deepEqual({ ballProperties, impact, delivery }, prior)
  assert.notEqual(balls.golf.material.friction, ballProperties.friction)
})
test('Compression estimate uses eccentric normal mass, series stiffness and equal spring forces', () => {
  const shot = createShot(golfStudy({ delivery }, { ballProperties, impact }))
  const { compressionEstimate: c, beforeJ, afterJ } = shot.events[0]
  const {
    velocity,
    normal,
    rotation: {
      armM: [, s, h],
      inertiaKgM2: [, pitch, yaw],
    },
  } = shot.properties.club
  close(
    1 / c.normalMassKg,
    1 / ballProperties.massKg + 1 / custom.massKg + (s * s) / yaw + (h * h) / pitch,
  )
  close(c.ballM * ballProperties.stiffnessNPerM, c.forceN)
  close(c.faceM * custom.stiffnessNPerM, c.forceN)
  close(c.forceN * (c.ballM + c.faceM), c.normalMassKg * dot(velocity, normal) ** 2)
  assert.ok(c.ballM > c.faceM && c.ballM < 2 * ballProperties.radiusM && afterJ < beforeJ)
  const stiffer = { ...ballProperties, stiffnessNPerM: 4e6 }
  const trial = createShot(golfStudy({ delivery }, { impact, ballProperties: stiffer }))
  assert.ok(trial.events[0].compressionEstimate.ballM < c.ballM)
  assert.notEqual(trial.initial.speed, shot.initial.speed)
})
test('A ball changes both launch and subsequent flight and stays fixed in single-stage controls', () => {
  const standard = createShot({ delivery })
  const customShot = createShot(golfStudy({ delivery }, { ballProperties }))
  assert.notEqual(standard.initial.speed, customShot.initial.speed)
  const launch = standard.initial
  const trial = simulateShot(golfStudy({ launch }, { ballProperties }))
  const baseline = simulateShot({ launch })
  assert.deepEqual(trial.launch, baseline.launch)
  assert.notEqual(trial.summary.carryM, baseline.summary.carryM)
  const source = { input: editorDefaults, delivery, atmosphere: {} }
  for (const stage of ['all', 'impact', 'air', 'ground']) {
    const [a, b] = studyOptions(source, { ballProperties }, stage)
    assert.equal(b.ball.massKg, stage === 'all' ? ballProperties.massKg : a.ball.massKg)
  }
})
test('Clamp attack and spin-loft responses before the coupled impulse, with no double-counted stiffness', () => {
  const { stiffnessNPerM, ...shape } = iron
  const normalLoss = {
    spinLoftOffsetDeg: 0,
    maxDeficitDeg: 5,
    lossPerDeg: 0,
    highStartMm: 4,
    highSpanMm: 10,
    highLossPerDegMm: 0,
    sideLossPerMm2: 0,
    attackReferenceDeg: -3,
    lossPerAttackDeg: 0.01,
    attackSpanDeg: 4,
    minRestitution: 0.6,
  }
  const tangent = { toe: -0.2, up: 0, upPerMm: 0.01 }
  const slipSlope = { referenceDeg: 25, spanDeg: 5, toePerDeg: 0.02, upPerDeg: 0.03 }
  const head = {
    ...shape,
    normalResponse: { restitution: 0.9, ratePerMps: 0 },
    strike: { normalLoss, tangent, slipSlope },
  }
  for (const [attack, loft, sign] of [
    [4, 8, 1],
    [-10, 42, -1],
  ]) {
    const shot = createShot(
      golfStudy(
        { delivery: { ...delivery, attack, dynamicLoft: loft } },
        { impact: { iron: head } },
      ),
    )
    close(shot.events[0].restitution, 0.9 - sign * 0.04)
    close(shot.properties.club.rotation.tangent.toe, -0.2 - sign * 0.1)
    close(shot.properties.club.rotation.tangent.up, 0.03 - sign * 0.15)
    assert.equal(shot.events[0].compressionEstimate, undefined)
    assert.ok(shot.events[0].afterJ <= shot.events[0].beforeJ)
  }
  for (const strike of [
    { slipSlope },
    { tangent, slipSlope: { ...slipSlope, spanDeg: 0 } },
    { normalLoss: { ...normalLoss, attackSpanDeg: -1 } },
  ])
    assert.throws(
      () => golfStudy({ delivery }, { impact: { iron: { ...head, strike } } }),
      RangeError,
    )
})
test('Invalid hidden heads and ball outcomes fail validation before selection', () => {
  for (const byClub of [
    {},
    null,
    { '3 Wood': { ...custom, carry: 30 } },
    { Hybrid: custom },
    { '5 Wood': { ...custom, massKg: 0 } },
    { Driver: { ...custom, friction: NaN } },
  ])
    assert.throws(() => golfStudy({ delivery }, { impact: { iron, byClub } }), RangeError)
  for (const change of [
    { massKg: 0 },
    { radiusM: Infinity },
    { friction: 0 },
    { restitution: 1.1 },
    { inertiaFactor: 1 },
    { stiffnessNPerM: 1e4 },
    { speed: 130 },
  ]) {
    assert.throws(
      () => golfStudy({ delivery }, { ballProperties: { ...ballProperties, ...change } }),
      RangeError,
    )
  }
})
test('Full studies start from standard equipment regardless of the comparison baseline', () => {
  for (const current of [delivery, undefined]) {
    const source = { input: editorDefaults, delivery: current, atmosphere: {} }
    for (const [prior, trial] of [
      [{ impact }, { ballProperties }],
      [{ ballProperties }, { impact }],
    ]) {
      const [, independent] = studyOptions(source, trial)
      const [, paired] = studyOptions(source, trial, 'all', undefined, prior)
      assert.deepEqual(paired, independent)
      const [base, isolated] = studyOptions(source, trial, 'air', undefined, prior)
      assert.deepEqual(isolated, base)
    }
  }
})
