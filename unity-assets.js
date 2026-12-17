import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

// Only the player, optional chart and validated navigation fields are public. Never
// serve a Unity project directory, build log, debug symbols or test records.
const types = {
  'range.loader.js': 'text/javascript',
  'range.framework.js': 'text/javascript',
  'range.wasm': 'application/wasm',
  'range.data': 'application/octet-stream',
}
// Whitelist fields here. A build marker must never become arbitrary script or data.
function navigation(body) {
  const { width, height, holes } = JSON.parse(body)
  if (width !== 2300 || height !== 2200 || !Array.isArray(holes) || holes.length !== 18)
    throw Error('Invalid Pebble Beach map')
  return {
    width,
    height,
    holes: holes.map(({ par, yards, route }) => {
      if (
        ![3, 4, 5].includes(par) ||
        !Number.isInteger(yards) ||
        yards < 1 ||
        yards > 1000 ||
        !Array.isArray(route) ||
        route.length < 2 ||
        route.length > 64
      )
        throw Error('Invalid Pebble Beach hole')
      return {
        par,
        yards,
        route: route.map(({ x, y }) => {
          if (
            !Number.isFinite(x) ||
            x < 0 ||
            x > width ||
            !Number.isFinite(y) ||
            y < 0 ||
            y > height
          )
            throw Error('Invalid Pebble Beach coordinates')
          return { x, y }
        }),
      }
    }),
  }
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
  let pebble = null
  const marker = join(directory, 'pebble-v1')
  if (existsSync(marker)) {
    pebble = navigation(readFileSync(marker, 'utf8'))
    const chart = readFileSync(join(directory, 'pebble.png'))
    if (
      chart.length < 24 ||
      chart.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      chart.readUInt32BE(16) !== pebble.width / 2 ||
      chart.readUInt32BE(20) !== pebble.height / 2
    )
      throw Error('Invalid Pebble Beach chart')
    hash.update('pebble-v1').update(JSON.stringify(pebble)).update(chart)
    files.push({ name: 'pebble.png', body: chart, type: 'image/png' })
  }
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
      ';globalThis.ARC_PEBBLE = ' +
      JSON.stringify(pebble) +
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
