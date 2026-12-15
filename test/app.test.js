import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createApp } from '../server.js'
import { deliveryLimits } from '../src/impact.js'
import { limits } from '../src/physics.js'
import * as theme from '../src/theme.js'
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
test('Canvas colors match the stylesheet tokens', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
  for (const [name, color] of Object.entries(theme))
    assert.equal(css.match(new RegExp('--' + name + ': (#[0-9a-f]{6});'))?.[1], color)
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
