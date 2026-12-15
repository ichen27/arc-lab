import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createApp } from '../server.js'
import { deliveryLimits } from '../src/impact.js'
import { limits } from '../src/physics.js'
test('Static elements and generated controls have distinct IDs', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
  const ids = [
    ...Array.from(html.matchAll(/ id="([^"]+)"/g), (m) => m[1]),
    ...Object.keys(limits),
    ...Object.keys(deliveryLimits),
    'surface',
    'engine',
  ]
  assert.equal(ids.length, new Set(ids).size)
})
test('The production server only serves the built application', async (t) => {
  const app = createApp().listen(0, '127.0.0.1')
  t.after(() => app.close())
  await once(app, 'listening')
  const url = 'http://127.0.0.1:' + app.address().port
  for (const path of [
    '/',
    '/health',
    '/app.js',
    '/style.css',
    '/arc.svg',
    '/notices.txt',
    '/inter.woff2',
  ]) {
    const res = await fetch(url + path)
    assert.equal(res.status, 200)
    assert.ok((await res.arrayBuffer()).byteLength > 0)
  }
  for (const path of ['/package.json', '/.env', '/server.js', '/src/app.js', '/unknown'])
    assert.equal((await fetch(url + path)).status, 404)
  assert.equal((await fetch(url, { method: 'POST' })).status, 405)
})
test('Versioned app assets resolve together, including the font inside the stylesheet', async (t) => {
  const app = createApp().listen(0, '127.0.0.1')
  t.after(() => app.close())
  await once(app, 'listening')
  const url = 'http://127.0.0.1:' + app.address().port
  const html = await (await fetch(url)).text()
  const [, base] = html.match(/src="(\/assets\/[a-f0-9]{24}\/)app.js"/)
  for (const file of ['app.js', 'style.css', 'inter.woff2', 'arc.svg']) {
    assert.ok(html.includes('="' + base + file + '"'))
    const content = await fetch(url + base + file)
    assert.equal(content.status, 200)
    assert.deepEqual(
      Buffer.from(await content.arrayBuffer()),
      readFileSync(new URL('../dist/' + file, import.meta.url)),
    )
  }
  const css = await (await fetch(url + base + 'style.css')).text()
  const [, font] = css.match(/url\(([^)]+\.woff2)\)/)
  assert.equal(new URL(font, url + base + 'style.css').pathname, base + 'inter.woff2')
  assert.equal((await fetch(url + base + 'server.js')).status, 404)
})
