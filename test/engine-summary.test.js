import { test } from 'node:test'
import assert from 'node:assert/strict'
import { engineSummary, windLabel } from '../src/engine-summary.js'

test('Sampled input labels fit the setup panel without changing saved precision', () => {
  const settings = Object.freeze({
    body: 1,
    headMassScale: 102.844,
    moiScale: 98.16,
    core: 90,
    cover: 101.123456,
    temperature: 27.155,
    humidity: 55.551,
    altitude: 1072.123,
    pressure: 0,
    wind: 7.800001,
    bearing: -132.222,
    drag: 102.99,
    lift: 112.1,
    surface: 'Green',
    grade: 1.5555,
    crossGrade: -0.3333,
  })
  const delivery = Object.freeze({ club: '7 Iron', side: -4.87654, height: 1.9 })
  const display = engineSummary({ delivery, settings })
  assert.match(display, /4\.9 mm heel, 1\.9 mm high/)
  assert.match(display, /Wind 7\.8 mph · -132\.2°/)
  assert.match(display, /Drag 103% · Lift 112\.1%/)
  assert.doesNotMatch(display, /\.\d\d/)
  assert.equal(windLabel(0, 180), 'Wind 0 mph')
  assert.match(
    engineSummary({
      settings: { ...settings, pressure: 990 },
      delivery: { ...delivery, side: 0, height: 0 },
    }),
    /Center[\s\S]+990 hPa/,
  )
})
