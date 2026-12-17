import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blueTees, distanceYards, layup, pinReading } from '../src/replay/yardage.js'

const route = [
  { x: 10, y: 20 },
  { x: 10, y: 20 + 300 * 0.9144 },
  { x: 10 + 400 * 0.9144, y: 20 + 300 * 0.9144 },
]
const projection = { x: 0.5, y: 0.4, depth: 80, horizontal: 457.2, rise: -3.048, pitch: -33 }

test('The 2026 blue card stays separate from the 2024 route fit', () => {
  assert.equal(blueTees.length, 18)
  assert.equal(
    blueTees.reduce((a, b) => a + b),
    6801,
  )
  assert.equal(blueTees[14], 392)
  assert.equal(blueTees[17], 541)
})

test('The ruler measures two horizontal legs independently of the direct line', () => {
  assert.equal(Math.round(distanceYards(route[0], route[2])), 500)
  assert.deepEqual(layup(route, route[1]), { fromTee: 300, toPin: 400 })
  assert.deepEqual(layup(route, route[2]), { fromTee: 500, toPin: 0 })
  assert.deepEqual(layup(route, route[0]), { fromTee: 0, toPin: 500 })
})

test('The flag reports horizontal yards and signed feet independently of the camera', () => {
  assert.deepEqual(pinReading(route, projection), { yards: 500, feet: -10 })
  assert.deepEqual(pinReading(route, { ...projection, depth: 150, rise: 6.1 }), {
    yards: 500,
    feet: 20,
  })
  assert.deepEqual(pinReading(route, { ...projection, horizontal: 457.2002, rise: 0 }), {
    yards: 500,
    feet: 0,
  })
})

test('Missing, invalid or mismatched player projections leave the guide hidden', () => {
  assert.equal(pinReading(route), null)
  for (const key of Object.keys(projection))
    assert.equal(pinReading(route, { ...projection, [key]: NaN }), null)
  assert.equal(pinReading(route, { ...projection, horizontal: 460 }), null)
})
