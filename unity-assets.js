import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

// Only these four public build products may cross into the browser. Never
// serve a Unity project directory, build log, debug symbols or test records.
const types = {
  'range.loader.js': 'text/javascript',
  'range.framework.js': 'text/javascript',
  'range.wasm': 'application/wasm',
  'range.data': 'application/octet-stream',
}
export function mountUnity(assets, directory) {
  const hash = createHash('sha256')
  const files = Object.entries(types).map(([name, type]) => {
    const body = readFileSync(join(directory, name))
    if (!body.length || (name.endsWith('.wasm') && body.readUInt32LE() !== 0x6d736100))
      throw Error('Invalid Unity build product: ' + name)
    hash.update(name).update(String(body.length)).update(body)
    return { name, type, body }
  })
  const portrait = existsSync(join(directory, 'portrait-v1'))
  if (portrait) hash.update('portrait-v1')
  const woods = existsSync(join(directory, 'woods-v1'))
  if (woods) hash.update('woods-v1')
  const base = '/unity/' + hash.digest('hex').slice(0, 24)
  for (const { name, type, body } of files)
    assets.set(base + '/' + name, { type, body, gzip: gzipSync(body, { level: 5 }) })
  assets.set(base + '/config.js', {
    type: 'text/javascript',
    body:
      'globalThis.ARC_UNITY = ' +
      JSON.stringify(base) +
      ';globalThis.ARC_PORTRAIT = ' +
      portrait +
      ';globalThis.ARC_WOODS = ' +
      woods +
      ';',
  })
  const index = assets.get('/index.html')
  index.body = index.body
    .toString()
    .replace(
      '<script defer src="app.js">',
      '<script defer src="' + base + '/config.js"></script><script defer src="app.js">',
    )
}
