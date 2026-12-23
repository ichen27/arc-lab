import assert from 'node:assert/strict'
import test from 'node:test'
import { simulateShot } from '../packages/physics/engine.js'
import { stock } from '../src/impact.js'
import { reboundSpin, chartPath } from '../src/material-inspector.js'
import { editorDefaults, materialOptions, studyOptions } from '../src/material-shot.js'

// Synthetic values exercise the comparison wiring without any measured records.
const prior = { dragBase: 0.25, dragSpin: 0.15, dragSlow: 0.1, liftSpin: 1.3, liftLimit: 3 }
const profile = {
  aero: { ...prior, dragLimit: 2 },
  impact: {
    wood: {
      depthM: 0.03,
      centerToeM: 0,
      centerUpM: 0,
      inertiaKgM2: [0.0003, 0.00035, 0.0005],
      stiffnessNPerM: 8e6,
    },
  },
  tee: {
    restitution: 0.44,
    ratePerMps: 0.03,
    rollLossPerMps: 0.04,
    friction: 0.4,
    tangentialRestitution: 0.1,
    slipLossPerMps: 0.01,
    pitchPerMps: 0.01,
  },
}
const source = {
  input: {
    ...editorDefaults,
    wind: 11,
    bearing: 30,
    drag: 98,
    lift: 97,
    decay: 5,
    surface: 'Green',
  },
  atmosphere: { altitudeM: 300, temperatureC: 18, humidityPct: 33 },
  delivery: { ...stock('Driver'), side: 8 },
}
const ground = (s) => s.events.find((e) => e.kind === 'ground')
test('Each private study setting changes only the selected stage under the same control inputs', () => {
  const original = structuredClone(source)
  const runs = {}
  for (const stage of ['impact', 'air', 'ground', 'all']) {
    const [base, trial] = studyOptions(source, profile, stage, prior)
    assert.deepEqual(base, { ...materialOptions(source, 'golf', prior), surface: 'fairway' })
    assert.deepEqual(base.air, trial.air)
    assert.deepEqual(base.delivery, trial.delivery)
    assert.equal(base.ball.massKg, trial.ball.massKg)
    assert.equal(trial.ball.aero.dragBase, prior.dragBase * 0.98)
    assert.equal(trial.ball.aero.liftSpin, prior.liftSpin * 0.97)
    assert.equal(trial.ball.aero.spinDecayPerS, base.ball.aero.spinDecayPerS)
    assert.equal(!!trial.head, ['impact', 'all'].includes(stage))
    assert.equal(!!trial.surface.teeResponse, ['ground', 'all'].includes(stage))
    assert.equal(!!trial.ball.aero.dragLimit, ['air', 'all'].includes(stage))
    runs[stage] = simulateShot(trial)
    runs.base = simulateShot(base)
  }
  assert.notDeepEqual(runs.base.launch, runs.impact.launch)
  assert.deepEqual(runs.base.launch, runs.air.launch)
  assert.deepEqual(runs.impact.launch, runs.all.launch)
  assert.notEqual(runs.base.summary.carryM, runs.air.summary.carryM)
  assert.deepEqual(ground(runs.ground).incoming, ground(runs.base).incoming)
  assert.deepEqual(ground(runs.ground).omegaIn, ground(runs.base).omegaIn)
  assert.notDeepEqual(ground(runs.ground).outgoing, ground(runs.base).outgoing)
  assert.deepEqual(source, original)
  assert.throws(() => studyOptions(source, profile, 'unknown'), RangeError)
})
test('Fixed launch skips impact and an unconfigured iron retains its standard impact', () => {
  for (const delivery of [undefined, stock('7 Iron')]) {
    const current = { ...source, delivery }
    const [baseline, trial] = studyOptions(current, profile)
    assert.deepEqual(baseline, { ...materialOptions(current), surface: 'fairway' })
    assert.equal(trial.head, undefined)
    assert.deepEqual(simulateShot(baseline).launch, simulateShot(trial).launch)
  }
})
test('Rebound backspin stays signed in the incoming horizontal frame', () => {
  const event = (x, y, a, b) => ({ incoming: [x, y, -3], omegaOut: [a, b, 0] })
  assert.ok(Math.abs(reboundSpin(event(5, 0, 0, -Math.PI)) - 30) < 1e-10)
  assert.ok(Math.abs(reboundSpin(event(0, 5, -Math.PI, 0)) + 30) < 1e-10)
  assert.equal(reboundSpin(event(0, 0, 1, 1)), null)
})

test('First hop starts at landing, shows signed travel and stops before roll', () => {
  const shot = simulateShot(studyOptions(source, profile, 'ground', prior)[1])
  const [landing, next] = shot.events.filter((e) => e.kind === 'ground')
  const path = chartPath(shot, 'hop')
  assert.deepEqual(path[0], [0, 0])
  assert.ok(path.some(([, z]) => z > 0))
  assert.deepEqual(path.at(-1), [next.position[0] - landing.position[0], next.position[2]])
  assert.deepEqual(chartPath(shot, 'flight').at(-1), [landing.position[0], landing.position[2]])
  const event = (time, x) => ({ kind: 'ground', time, position: [x, 0, 0] })
  const reverse = { positions_m: [], events: [event(0.1, 1), event(0.23, 0.5)] }
  assert.deepEqual(chartPath(reverse, 'hop'), [
    [0, 0],
    [-0.5, 0],
  ])
  reverse.events.pop()
  assert.deepEqual(chartPath(reverse, 'hop'), [[0, 0]])
})

test('A full previous study holds the other two stages fixed for each isolated change', () => {
  const next = {
    impact: { wood: { ...profile.impact.wood, depthM: 0.02 } },
    aero: { ...prior, liftLow: 6, liftScale: 0.02 },
    tee: { ...profile.tee, shearPerMps2: 0.001 },
  }
  for (const stage of ['air', 'ground', 'impact', 'all']) {
    const [before, after] = studyOptions(source, next, stage, undefined, profile)
    const [, old] = studyOptions(source, profile)
    const [, trial] = studyOptions(source, next)
    assert.deepEqual(before, old)
    for (const [property, key] of [
      ['head', 'impact'],
      ['surface', 'ground'],
      ['ball', 'air'],
    ])
      assert.deepEqual(after[property], (stage === key || stage === 'all' ? trial : old)[property])
  }
  const fixed = studyOptions({ ...source, delivery: undefined }, next, 'all', undefined, profile)
  assert.deepEqual(...fixed.map((q) => simulateShot(q).launch))
  assert.ok(profile.impact.wood)
  for (const lift of [0, 150]) {
    const [, trial] = studyOptions(
      { ...source, input: { ...source.input, lift } },
      next,
      'air',
      undefined,
      profile,
    )
    assert.equal(trial.ball.aero.liftLow, (6 * lift) / 100)
    assert.ok(Number.isFinite(simulateShot(trial).summary.carryM))
  }
})
