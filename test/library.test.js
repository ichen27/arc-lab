import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { demoTests } from '../packages/physics/contract.js'
import { createApp } from '../server.js'
import { landingMiss, summary, targetPoint } from '../src/summary.js'
import { yard } from '../src/physics.js'

const host = 'lab.example.test'
const origin = 'https://' + host
const api = '/api/tests'
const asJSON = (value) => JSON.parse(JSON.stringify(value))
const [iron, toe] = asJSON(demoTests())

function library(t) {
  const dataDir = mkdtempSync(join(tmpdir(), 'arc-lab-'))
  t.after(() => rmSync(dataDir, { recursive: true, force: true }))
  return { dataDir, origin }
}

async function start(t, options) {
  const app = createApp(options).listen(0, '127.0.0.1')
  await once(app, 'listening')
  const stop = async () => {
    if (app.listening) await once(app.close(), 'close')
  }
  t.after(stop)
  // Connect to loopback and model the verified headers supplied by the private proxy.
  async function send(path = api, method = 'GET', body, overrides) {
    const headers = {
      host,
      'x-forwarded-host': host,
      'x-forwarded-proto': 'https',
      'cf-access-authenticated-user-email': 'owner@example.test',
      'x-arc-lab': '1',
      'sec-fetch-site': 'same-origin',
      ...(method !== 'GET' && { origin, 'content-type': 'application/json' }),
      ...overrides,
    }
    for (const key in headers) if (headers[key] === null) delete headers[key]
    const req = request({
      hostname: '127.0.0.1',
      port: app.address().port,
      path,
      method,
      headers,
      agent: false,
      signal: AbortSignal.timeout(5000),
    })
    req.end(typeof body === 'string' ? body : JSON.stringify(body))
    const [res] = await once(req, 'response')
    let text = ''
    for await (const chunk of res.setEncoding('utf8')) text += chunk
    const data = res.headers['content-type']?.startsWith('application/json')
      ? JSON.parse(text)
      : text
    return { status: res.statusCode, headers: res.headers, data }
  }
  return { send, stop }
}

test('Summaries use radial carry and signed offline at first contact, before roll', () => {
  const reference = { carry: 150, offline: -90, spin: 6200, axis: 5 }
  assert.deepEqual(targetPoint(reference), { x: 120 * yard, y: -90 * yard, z: 0 })
  assert.ok(Math.abs(landingMiss({ x: 123 * yard, y: -86 * yard }, reference) - 5) < 1e-10)
  const result = summary({ ...toe, reference }, 'test', 7)
  assert.equal(result.id, 'test')
  assert.equal(result.created, 7)
  for (const key of ['current', 'pinned']) {
    const { path, first, input, delivery } = toe[key]
    const [, x, y] = path[first]
    const flight = result[key]
    assert.equal(flight.carry, Math.hypot(x, y) / yard)
    assert.equal(flight.offline, y / yard)
    assert.ok(Math.abs(flight.miss - Math.hypot(x / yard - 120, y / yard + 90)) < 1e-10)
    assert.equal(flight.spin, input.spin)
    assert.equal(flight.axis, input.axis)
    assert.equal(flight.club, delivery.club)
    assert.ok(flight.shape.length > 2 && flight.shape.length <= 35)
    assert.deepEqual(flight.shape[0], [0, 0])
    assert.deepEqual(flight.shape.at(-1), [x, 0])
    assert.ok(flight.shape.some(([, height]) => height > 0))
  }
  const single = summary({ current: iron.current }, 'single')
  assert.ok(!('miss' in single.current))
  assert.ok(!('pinned' in single))
})

test('Unconfigured builds expose no private library even with proxy headers', async (t) => {
  const { send } = await start(t)
  assert.doesNotMatch((await send('/')).data, /data-library="private"/)
  assert.equal((await send()).status, 404)
  assert.equal((await send(api + '/archive-1')).status, 404)
  assert.equal((await send(api, 'POST', iron)).status, 405)
  const { dataDir } = library(t)
  for (const invalid of ['http://' + host, origin + '/path'])
    assert.throws(() => createApp({ dataDir, origin: invalid }))
  assert.throws(() => createApp({ origin }))
})

test('Private requests require verified proxy headers and same-origin browser access', async (t) => {
  const { send } = await start(t, library(t))
  assert.match((await send('/')).data, /data-library="private"/)
  const list = await send()
  assert.equal(list.status, 200)
  assert.deepEqual(list.data, { saved: [], archive: [] })
  assert.equal(list.headers['cache-control'], 'private, no-store')
  assert.equal(list.headers['cross-origin-resource-policy'], 'same-origin')
  assert.equal(list.headers['x-content-type-options'], 'nosniff')
  for (const headers of [
    { host: 'other.example.test' },
    { 'x-forwarded-host': null },
    { 'x-forwarded-host': 'other.example.test' },
    { 'x-forwarded-proto': 'http' },
    { 'cf-access-authenticated-user-email': null },
    { 'x-arc-lab': null },
    { 'sec-fetch-site': 'cross-site' },
    { origin: 'https://other.example.test' },
  ]) {
    assert.equal((await send(api, 'GET', undefined, headers)).status, 403, JSON.stringify(headers))
  }
  for (const value of [null, 'https://other.example.test']) {
    assert.equal((await send(api, 'POST', iron, { origin: value })).status, 403)
    assert.equal(
      (await send(api + '/archive-1', 'DELETE', undefined, { origin: value })).status,
      403,
    )
  }
  assert.deepEqual((await send()).data.saved, [])
})

test('Archive entries open read-only and the private files have no static URL', async (t) => {
  const options = library(t)
  const file = join(options.dataDir, 'archive.json')
  const archive = JSON.stringify([iron])
  writeFileSync(file, archive)
  const { send } = await start(t, options)
  const { data } = await send()
  assert.deepEqual(data.archive, asJSON([summary(iron, 'archive-1')]))
  const item = api + '/' + data.archive[0].id
  assert.deepEqual((await send(item)).data, iron)
  assert.equal((await send(item, 'DELETE')).status, 404)
  assert.equal((await send(item, 'POST', toe)).status, 405)
  assert.equal((await send(item, 'PUT', toe)).status, 405)
  assert.deepEqual((await send(item)).data, iron)
  assert.equal(readFileSync(file, 'utf8'), archive)
  for (const path of ['/archive.json', '/tests/', api + '/../../archive.json', api + '/archive-2'])
    assert.equal((await send(path)).status, 404)
})

test('Invalid uploads fail without creating records or temporary files', async (t) => {
  const options = library(t)
  const { send } = await start(t, options)
  assert.equal((await send(api, 'POST', iron, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await send(api, 'POST', 'broken JSON')).status, 400)
  assert.equal((await send(api, 'POST', { ...iron, name: '' })).status, 400)
  const bad = { ...iron, current: { ...iron.current, first: -1 } }
  assert.equal((await send(api, 'POST', bad)).status, 400)
  const large = ' '.repeat(3 * 1024 * 1024 + 1)
  // Reject a declared oversize before upload and enforce the same cap on streamed data.
  assert.equal((await send(api, 'POST', '', { 'content-length': large.length })).status, 413)
  assert.equal((await send(api, 'POST', large, { 'transfer-encoding': 'chunked' })).status, 413)
  assert.deepEqual((await send()).data.saved, [])
  assert.deepEqual(readdirSync(join(options.dataDir, 'tests')), [])
})

test('Saving, reopening and deleting a sanitized comparison survive server restarts', async (t) => {
  const options = library(t)
  const first = await start(t, options)
  const { status, data } = await first.send(api, 'POST', { ...toe, id: 'archive-1', extra: 'omit' })
  assert.equal(status, 201)
  assert.match(data.id, /^[a-f0-9-]{36}$/)
  assert.ok(Number.isInteger(data.created))
  assert.deepEqual(data, summary(toe, data.id, data.created))
  assert.ok(!('path' in data.current))
  const item = api + '/' + data.id
  const file = join(options.dataDir, 'tests', data.id + '.json')
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { created: data.created, test: toe })
  assert.equal((await first.send('/tests/' + data.id + '.json')).status, 404)
  assert.deepEqual((await first.send(item)).data, toe)
  await first.stop()
  const second = await start(t, options)
  assert.deepEqual((await second.send()).data, { saved: [data], archive: [] })
  assert.deepEqual((await second.send(item)).data, toe)
  assert.equal((await second.send(item, 'DELETE', undefined, { origin: null })).status, 403)
  assert.deepEqual((await second.send(item, 'DELETE')).data, { deleted: true })
  assert.equal((await second.send(item)).status, 404)
  assert.equal((await second.send(item, 'DELETE')).status, 404)
  await second.stop()
  const third = await start(t, options)
  assert.deepEqual((await third.send()).data.saved, [])
  assert.equal((await third.send(item)).status, 404)
})

test('A full reference survives private storage and has its own landing miss', async (t) => {
  const { send } = await start(t, library(t))
  const { delivery, ...trackman } = iron.current
  const { speed, loft, direction, spin, axis } = trackman.input
  const reference = { speed, loft, direction, spin, axis, carry: 150, offline: 2 }
  const value = { ...toe, trackman, reference }
  const { status, data } = await send(api, 'POST', value)
  assert.equal(status, 201)
  assert.equal(data.trackman.miss, summary(value, data.id).trackman.miss)
  assert.ok(!('path' in data.trackman))
  assert.deepEqual((await send(api + '/' + data.id)).data.trackman, asJSON(trackman))
})

test('Private predictions require authentication, never return training parameters and save only on request', async (t) => {
  const options = library(t)
  const path = api + '/predict'
  const input = iron.current.input
  const empty = await start(t, options)
  assert.equal((await empty.send(path, 'POST', { input })).status, 404)
  const model = {
    aero: [0.21, 0.18, 0.1, 1.6, 3],
    center: [100, 20, 0, 4000, 0],
    scale: [20, 10, 5, 1000, 5],
    low: [10, 1, -30, 0, -90],
    high: [200, 65, 30, 14000, 90],
    correction: [1, 1, 1, 120, 1].map((v) => [v, 0, 0, 0, 0, 0]),
    residual: [[[1, 1, 1, 1], 1, 0.1]],
  }
  writeFileSync(join(options.dataDir, 'prediction.json'), JSON.stringify(model))
  const { send } = await start(t, options)
  assert.equal((await send('/prediction.json')).status, 404)
  assert.match((await send('/')).data, /data-model="enabled"/)
  assert.equal(
    (await send(path, 'POST', { input }, { origin: 'https://elsewhere.example' })).status,
    403,
  )
  assert.equal((await send(path, 'POST', { input: { ...input, spin: null } })).status, 400)
  const { data, status, headers } = await send(path, 'POST', { input })
  assert.equal(status, 200)
  assert.equal(headers['cache-control'], 'private, no-store')
  assert.doesNotMatch(JSON.stringify(data), /aero|correction|residual/)
  assert.equal(data.reference.prediction, 'estimated')
  assert.deepEqual((await send()).data.saved, [])
  const saved = await send(api, 'POST', data)
  assert.equal(saved.data.prediction, 'estimated')
  assert.deepEqual((await send(api + '/' + saved.data.id)).data, data)
})

test('The private delivery endpoint never accepts a launch as a delivery or returns model weights', async (t) => {
  const opts = library(t)
  const deliveryModel = {
    schema: 'arc-lab/delivery-v1',
    low: [15, 4, -15, -20, -20, -32, -17],
    high: [135, 67, 12, 20, 20, 32, 17],
    weights: Array.from({ length: 7 }, (_, i) => Array([2, 4, 6].includes(i) ? 12 : 19).fill(0)),
    support: {},
  }
  writeFileSync(join(opts.dataDir, 'delivery.json'), JSON.stringify(deliveryModel))
  writeFileSync(
    join(opts.dataDir, 'aero.json'),
    JSON.stringify({ drag: 105, lift: 115, private: 'omit' }),
  )
  const { send } = await start(t, opts)
  assert.deepEqual((await send(api + '/aero')).data, { drag: 105, lift: 115 })
  const path = api + '/delivery'
  const data = { delivery: iron.current.delivery }
  assert.equal((await send(path, 'POST', data, { 'x-arc-lab': null })).status, 403)
  assert.equal((await send(path, 'POST', { delivery: iron.current.input })).status, 400)
  const r = await send(path, 'POST', data)
  assert.equal(r.status, 200)
  assert.equal(r.data.prediction, 'extrapolated')
  assert.equal(r.data.weights, undefined)
  assert.equal((await send('/delivery.json')).status, 404)
})
test('An engine test retains pre-swing controls through a private save and replay', async (t) => {
  const { send } = await start(t, library(t))
  const settings = {
    body: 1,
    groundForce: 950,
    trunkTorque: 255,
    armTorque: 195,
    wristTorque: 47,
    release: 155,
    shaftHz: 7,
    twistHz: 60,
    damping: 12,
    headMassScale: 100,
    moiScale: 100,
    core: 100,
    cover: 100,
    moisture: 0,
    grass: 0,
    depth: 0,
    bounce: 7,
    temperature: 20,
    altitude: 0,
    pressure: 0,
    humidity: 50,
    wind: 0,
    bearing: 90,
    shear: 0.14,
    drag: 100,
    lift: 100,
    decay: 4,
    grade: 0,
    crossGrade: 0,
    firmness: 100,
    wetness: 0,
    surface: 'Fairway',
  }
  const experiment = { version: 1, delivery: iron.current.delivery, settings }
  const payload = { ...iron, current: { ...iron.current, profile: 'Dimple engine v1' }, experiment }
  const saved = await send(api, 'POST', payload)
  assert.equal(saved.status, 201)
  const replay = await send(api + '/' + saved.data.id)
  assert.deepEqual(replay.data.experiment, experiment)
  assert.deepEqual(replay.data.current.path, iron.current.path)
  for (const bad of [
    { body: 0.4 },
    { pressure: 35 },
    { wind: 80 },
    { core: -1 },
    { surface: 'Unknown' },
  ]) {
    const invalid = { ...payload, experiment: { ...experiment, settings: { ...settings, ...bad } } }
    assert.equal((await send(api, 'POST', invalid)).status, 400)
  }
})
