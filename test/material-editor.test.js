import { test } from 'node:test'
import assert from 'node:assert/strict'
import { materialShot, editorDefaults, materialOptions } from '../src/material-shot.js'
import { profiles, stock, example } from '../src/impact.js'
import { simulateShot } from '../packages/physics/engine.js'
import { packShot, unpackShot } from '../packages/physics/contract.js'
import { csv } from '../src/export.js'
import { yard } from '../src/physics.js'
test('Editor defaults, inspector and standalone engine agree for every club and fixed launch', () => {
  assert.equal(editorDefaults.engine, 'Materials')
  for (const delivery of [undefined, example, ...Object.keys(profiles).map(stock)]) {
    const a = materialShot(editorDefaults, delivery)
    const b = simulateShot(delivery ? { delivery } : { launch: editorDefaults })
    const c = simulateShot(materialOptions(a))
    assert.deepEqual(b.events, c.events)
    assert.equal(a.carry, b.summary.carryM / yard)
    assert.equal(a.total, b.summary.totalM / yard)
    assert.equal(a.end.t, b.summary.restS)
    assert.equal(a.end.speed, 0)
    assert.deepEqual(
      a.ground.contacts.map((e) => e.t),
      b.events.filter((e) => e.kind === 'ground').map((e) => e.time),
    )
    const saved = JSON.parse(JSON.stringify(packShot(a)))
    const restored = unpackShot(saved)
    assert.deepEqual(JSON.parse(JSON.stringify(packShot(restored))), saved)
    assert.equal(restored.first.z, 0)
    assert.equal(restored.profile, 'Arc Lab materials v2')
  }
})
test('Shared weather and controls change the trajectory and survive a portable replay', () => {
  const input = {
    ...editorDefaults,
    wind: 14,
    bearing: 37,
    drag: 85,
    lift: 70,
    decay: 8,
    surface: 'Green',
  }
  const weather = { temperatureC: 23, altitudeM: 1000, humidityPct: 30, shearExponent: 0.2 }
  const a = materialShot(input, example, weather),
    b = simulateShot(materialOptions(a))
  assert.equal(a.carry, b.summary.carryM / yard)
  assert.notEqual(a.carry, materialShot(editorDefaults, example).carry)
  const restored = unpackShot(packShot(a))
  assert.equal(restored.input.engine, 'Materials')
  assert.deepEqual(restored.atmosphere, weather)
  assert.equal(csv(restored), csv(a))
  assert.match(csv(restored), /Arc Lab materials v2/)
})

test('A private material comparison changes only the specified golf flight', () => {
  const golfAero = { dragBase: 0.28, dragSlow: 0.07, dragSpin: 0.21, liftSpin: 1.3, liftLimit: 4 }
  const current = materialShot(editorDefaults, example)
  const a = materialOptions(current, 'golf', golfAero)
  const b = materialOptions(current)
  assert.equal(a.ball.aero.dragBase, golfAero.dragBase)
  assert.notEqual(simulateShot(a).summary.carryM, current.carry * yard)
  assert.deepEqual(materialOptions(current, 'foam', golfAero), materialOptions(current, 'foam'))
  assert.deepEqual(materialOptions(current), b)
  assert.deepEqual(materialShot(editorDefaults, example), current)
})
