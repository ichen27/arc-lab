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
