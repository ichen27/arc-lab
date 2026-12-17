import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

// Only the player, optional charts and validated navigation fields are public. Never
// serve a Unity project directory, build log, debug symbols or test records.
const types = {
  'range.loader.js': 'text/javascript',
  'range.framework.js': 'text/javascript',
  'range.wasm': 'application/wasm',
  'range.data': 'application/octet-stream',
}
// Whitelist fields here. A build marker must never become arbitrary script or data.
function navigation(data, name, count) {
  const { width, height, holes } = data ?? {}
  const course = name === 'Pebble Beach'
  // Allow submillimetre rounding when converting the 200 × 360 yard field to metres.
  const dimensions = course
    ? width === 2300 && height === 2200
    : Number.isFinite(width) &&
      Number.isFinite(height) &&
      Math.abs(width - 182.88) < 0.001 &&
      Math.abs(height - 329.184) < 0.001
  if (!dimensions || !Array.isArray(holes) || holes.length !== count)
    throw Error('Invalid ' + name + ' map')
  return {
    width,
    height,
    holes: holes.map((hole) => {
      const { par, yards, route } = hole ?? {}
      if (
        (course && ![3, 4, 5].includes(par)) ||
        !Number.isInteger(yards) ||
        yards < 1 ||
        yards > 1000 ||
        !Array.isArray(route) ||
        route.length < 2 ||
        route.length > (course ? 64 : 2)
      )
        throw Error('Invalid ' + name + ' hole')
      return {
        ...(course ? { par } : {}),
        yards,
        route: route.map((point) => {
          const { x, y } = point ?? {}
          if (
            !Number.isFinite(x) ||
            x < 0 ||
            x > width ||
            !Number.isFinite(y) ||
            y < 0 ||
            y > height
          )
            throw Error('Invalid ' + name + ' coordinates')
          return { x, y }
        }),
      }
    }),
  }
}
function chartFile(directory, name, width, height) {
  const body = readFileSync(join(directory, name))
  if (
    body.length < 24 ||
    body.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452' ||
    body.readUInt32BE(16) !== width ||
    body.readUInt32BE(20) !== height
  )
    throw Error('Invalid Unity chart: ' + name)
  return { name, body, type: 'image/png' }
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
    pebble = navigation(JSON.parse(readFileSync(marker, 'utf8')), 'Pebble Beach', 18)
    const chart = chartFile(directory, 'pebble.png', pebble.width / 2, pebble.height / 2)
    hash.update('pebble-v1').update(JSON.stringify(pebble)).update(chart.body)
    files.push(chart)
  }
  let practice = null
  const practiceMarker = join(directory, 'practice-v1')
  if (existsSync(practiceMarker)) {
    if (!pebble) throw Error('practice-v1 requires pebble-v1')
    const data = JSON.parse(readFileSync(practiceMarker, 'utf8'))
    practice = {
      range: navigation(data?.range, 'range', 5),
      pins: navigation(data?.pins, 'pins', 10),
    }
    hash.update('practice-v1').update(JSON.stringify(practice))
    for (const name of ['range.png', 'pins.png']) {
      const chart = chartFile(directory, name, 400, 720)
      hash.update(name).update(String(chart.body.length)).update(chart.body)
      files.push(chart)
    }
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
      ';globalThis.ARC_PRACTICE = ' +
      JSON.stringify(practice) +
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
