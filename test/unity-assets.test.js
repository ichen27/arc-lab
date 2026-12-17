import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server.js'

test('Unity is optional and versioned. Only the four release files are served', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'replay-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const files = ['range.loader.js', 'range.framework.js', 'range.data', 'range.wasm']
  for (const file of [...files, 'secret.txt']) writeFileSync(join(dir, file), file)
  assert.throws(() => createApp(undefined, dir), /Invalid Unity/)
  writeFileSync(join(dir, 'range.wasm'), '\0asm')
  async function start(directory) {
    const server = createApp(undefined, directory).listen(0, '127.0.0.1')
    t.after(() => server.close())
    await once(server, 'listening')
    return 'http://127.0.0.1:' + server.address().port
  }
  const ordinary = await fetch(await start())
  assert.doesNotMatch(await ordinary.text(), /config\.js/)
  assert.doesNotMatch(ordinary.headers.get('content-security-policy'), /wasm-unsafe-eval/)
  const url = await start(dir)
  const html = await (await fetch(url)).text()
  const [, base] = html.match(/(\/unity\/[0-9a-f]{24})\/config\.js/)
  assert.ok(html.indexOf(base) < html.indexOf('/app.js"'))
  assert.ok((await (await fetch(url + base + '/config.js')).text()).includes(base))
  for (const file of files) {
    const res = await fetch(url + base + '/' + file)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-encoding'), 'gzip')
    assert.match(res.headers.get('cache-control'), /immutable/)
    if (file === 'range.wasm') assert.equal(res.headers.get('content-type'), 'application/wasm')
    assert.equal(await res.text(), file === 'range.wasm' ? '\0asm' : file)
  }
  const raw = await fetch(url + base + '/range.data', {
    headers: { 'accept-encoding': 'gzip;q=0' },
  })
  assert.equal(raw.headers.get('content-encoding'), null)
  assert.equal(await raw.text(), 'range.data')
  assert.equal((await fetch(url + base + '/secret.txt')).status, 404)
  assert.match(await (await fetch(url + base + '/config.js')).text(), /ARC_PORTRAIT = false/)
  writeFileSync(join(dir, 'portrait-v1'), 'Static finish')
  const updated = await start(dir)
  const config = (await (await fetch(updated)).text()).match(
    /(\/unity\/[0-9a-f]{24})\/config\.js/,
  )[1]
  assert.notEqual(config, base)
  assert.match(await (await fetch(updated + config + '/config.js')).text(), /ARC_PORTRAIT = true/)
  assert.equal((await fetch(updated + config + '/portrait-v1')).status, 404)
  assert.match(await (await fetch(updated + config + '/config.js')).text(), /ARC_WOODS = false/)
  writeFileSync(join(dir, 'woods-v1'), 'Player')
  const v3 = await start(dir)
  const route = (await (await fetch(v3)).text()).match(/(\/unity\/[0-9a-f]{24})\/config\.js/)[1]
  assert.notEqual(route, config)
  assert.match(await (await fetch(v3 + route + '/config.js')).text(), /ARC_WOODS = true/)
  assert.equal((await fetch(v3 + route + '/woods-v1')).status, 404)
  writeFileSync(join(dir, 'range.data'), 'changed binary')
  const next = await start(dir)
  assert.equal((await fetch(next + base + '/range.wasm')).status, 404)
})

function explorerFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pebble-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['loader.js', 'framework.js', 'data', 'wasm'])
    writeFileSync(join(dir, 'range.' + name), '\0asm')
  const course = {
    width: 2300,
    height: 2200,
    holes: Array.from({ length: 18 }, () => ({
      par: 4,
      yards: 412,
      route: [
        { x: 150, y: 600 },
        { x: 200, y: 300 },
      ],
      extra: 'unrelated',
    })),
  }
  const marker = join(dir, 'pebble-v1')
  const chart = Buffer.from('89504e470d0a1a0a0000000d494844520000047e0000044c', 'hex')
  async function mount() {
    const app = createApp(undefined, dir).listen(0, '127.0.0.1')
    t.after(() => app.close())
    await once(app, 'listening')
    const origin = 'http://127.0.0.1:' + app.address().port
    const html = await (await fetch(origin)).text()
    return origin + html.match(/(\/unity\/[0-9a-f]{24})\/config\.js/)[1]
  }
  return { dir, course, marker, chart, mount }
}

test('Only a complete chart and sanitized 18-hole navigation enable the explorer', async (t) => {
  const { dir, course, marker, chart, mount } = explorerFixture(t)
  writeFileSync(marker, JSON.stringify(course))
  assert.throws(() => createApp(undefined, dir), /pebble.png/)
  writeFileSync(join(dir, 'pebble.png'), chart)
  const base = await mount()
  const config = await (await fetch(base + '/config.js')).text()
  assert.match(config, /ARC_PEBBLE = \{"width":2300/)
  assert.doesNotMatch(config, /unrelated/)
  assert.match(config, /ARC_PRACTICE = null;/)
  assert.equal((await fetch(base + '/range.png')).status, 404)
  assert.equal((await fetch(base + '/pebble-v1')).status, 404)
  const png = await fetch(base + '/pebble.png')
  assert.equal(png.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await png.arrayBuffer()), chart)
  course.holes[8].route[0].y = 625
  writeFileSync(marker, JSON.stringify(course))
  assert.notEqual(new URL(await mount()).pathname, new URL(base).pathname)
  course.holes[0].route[0].x = -1
  writeFileSync(marker, JSON.stringify(course))
  assert.throws(() => createApp(undefined, dir), /coordinates/)
  course.holes.pop()
  writeFileSync(marker, JSON.stringify(course))
  assert.throws(() => createApp(undefined, dir), /Invalid Pebble Beach map/)
})

function field(count) {
  return {
    width: 182.880005,
    height: 329.18399,
    holes: Array.from({ length: count }, (_, i) => ({
      yards: 52 + i,
      route: [
        { x: 91.44, y: 310.896 },
        { x: 73.152 + i, y: 267.0048 },
      ],
    })),
  }
}

test('Both practice charts and only the validated navigation are served and versioned', async (t) => {
  const { dir, course, marker, chart, mount } = explorerFixture(t)
  writeFileSync(marker, JSON.stringify(course))
  writeFileSync(join(dir, 'pebble.png'), chart)
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000190000002d0', 'hex')
  for (const name of ['range.png', 'pins.png']) writeFileSync(join(dir, name), png)
  const previous = await mount()
  assert.equal((await fetch(previous + '/pins.png')).status, 404)
  const data = { range: field(5), pins: field(10) }
  const untrusted = structuredClone(data)
  untrusted.private = 'unrelated'
  untrusted.range.holes[0].par = 3
  untrusted.pins.holes[1].route[0].note = 'unrelated'
  writeFileSync(join(dir, 'practice-v1'), JSON.stringify(untrusted))
  const base = await mount()
  const config = await (await fetch(base + '/config.js')).text()
  assert.deepEqual(JSON.parse(config.match(/ARC_PRACTICE = (.*?);globalThis.ARC_PEBBLE/)[1]), data)
  assert.doesNotMatch(config, /unrelated/)
  assert.equal((await fetch(base + '/practice-v1')).status, 404)
  let path = new URL(base).pathname
  assert.notEqual(path, new URL(previous).pathname)
  for (const name of ['range.png', 'pins.png']) {
    const res = await fetch(base + '/' + name)
    assert.equal(res.headers.get('content-type'), 'image/png')
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), png)
    writeFileSync(join(dir, name), Buffer.concat([png, Buffer.from('updated')]))
    const next = new URL(await mount()).pathname
    assert.notEqual(next, path)
    path = next
  }
  untrusted.pins.holes[0].yards++
  writeFileSync(join(dir, 'practice-v1'), JSON.stringify(untrusted))
  assert.notEqual(new URL(await mount()).pathname, path)
})

test('Practice requires Pebble Beach, both 400 × 720 charts and two-point target routes', (t) => {
  const { dir, course, marker, chart } = explorerFixture(t)
  const practice = join(dir, 'practice-v1')
  const data = { range: field(5), pins: field(10) }
  const start = () => createApp(undefined, dir)
  writeFileSync(practice, JSON.stringify(data))
  assert.throws(start, /requires pebble-v1/)
  writeFileSync(marker, JSON.stringify(course))
  writeFileSync(join(dir, 'pebble.png'), chart)
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000190000002d0', 'hex')
  for (const name of ['range.png', 'pins.png']) {
    assert.throws(start, { code: 'ENOENT' })
    writeFileSync(join(dir, name), chart)
    assert.throws(start, /Invalid Unity chart/)
    writeFileSync(join(dir, name), png)
  }
  for (const corrupt of [
    (d) => delete d.pins,
    (d) => (d.range.width = '182.88'),
    (d) => (d.pins.height = 329),
    (d) => d.range.holes.pop(),
    (d) => d.pins.holes.pop(),
    (d) => (d.range.holes[0].yards = 0),
    (d) => d.pins.holes[0].route.push({ x: 1, y: 2 }),
    (d) => d.range.holes[1].route.pop(),
    (d) => (d.range.holes[2].route[0].x = 184),
    (d) => (d.pins.holes[3].route[1].y = null),
  ]) {
    const bad = structuredClone(data)
    corrupt(bad)
    writeFileSync(practice, JSON.stringify(bad))
    assert.throws(start, /Invalid (range|pins)/, String(corrupt))
  }
})
