import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  existsSync,
} from 'node:fs'
import { predictDelivery } from './delivery-model.js'
import { compareShot } from './prediction.js'
import { summary } from './summary.js'
import { validateTest } from '../packages/physics/contract.js'

const maxBytes = 3 * 1024 * 1024
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
function json(res, code, value) {
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  })
  res.end(JSON.stringify(value))
}

// Opt in only on a loopback service behind an authenticating, single-owner
// proxy. That proxy strips incoming identity headers and sets the verified user.
export function createLibrary({ dataDir, origin }) {
  const url = new URL(origin)
  if (url.protocol !== 'https:' || url.origin !== origin || !dataDir)
    throw Error('Private library needs an HTTPS origin and a data directory.')
  const dir = join(dataDir, 'tests')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = (id) => join(dir, id + '.json')
  const saved = new Map()
  for (const name of readdirSync(dir)) {
    const id = name.slice(0, -5)
    if (!name.endsWith('.json') || !uuid.test(id)) continue
    const { created, test } = JSON.parse(readFileSync(file(id), 'utf8'))
    saved.set(id, summary(validateTest(test), id, created))
  }
  const modelFile = join(dataDir, 'prediction.json')
  const model = existsSync(modelFile) ? JSON.parse(readFileSync(modelFile, 'utf8')) : null
  const deliveryFile = join(dataDir, 'delivery.json')
  const deliveryModel = existsSync(deliveryFile)
    ? JSON.parse(readFileSync(deliveryFile, 'utf8'))
    : null
  const fitFile = join(dataDir, 'aero.json')
  const fit = existsSync(fitFile) ? JSON.parse(readFileSync(fitFile, 'utf8')) : null
  const archiveFile = join(dataDir, 'archive.json')
  const archive = new Map()
  if (existsSync(archiveFile)) {
    const tests = JSON.parse(readFileSync(archiveFile, 'utf8'))
    for (const [i, value] of tests.entries()) archive.set('archive-' + (i + 1), validateTest(value))
  }
  const archived = [...archive].map(([id, test]) => summary(test, id))
  const handle = async (req, res, path) => {
    const h = req.headers
    if (
      h.host !== url.host ||
      h['x-forwarded-host'] !== url.host ||
      h['x-forwarded-proto'] !== 'https' ||
      !h['cf-access-authenticated-user-email'] ||
      h['x-arc-lab'] !== '1' ||
      (h['sec-fetch-site'] && h['sec-fetch-site'] !== 'same-origin') ||
      ((h.origin || req.method !== 'GET') && h.origin !== origin)
    )
      return json(res, 403, { error: 'Private library' })
    const match = /^\/api\/tests(?:\/([a-z0-9-]+))?$/.exec(path)
    if (!match) return json(res, 404, { error: 'Unknown path' })
    const id = match[1]
    try {
      if (req.method === 'GET') {
        if (!id) return json(res, 200, { saved: [...saved.values()], archive: archived })
        if (id === 'aero' && fit && Number.isFinite(fit.drag) && Number.isFinite(fit.lift))
          return json(res, 200, { drag: fit.drag, lift: fit.lift })
        if (archive.has(id)) return json(res, 200, archive.get(id))
        if (saved.has(id))
          return json(res, 200, validateTest(JSON.parse(readFileSync(file(id), 'utf8')).test))
        return json(res, 404, { error: 'Missing test' })
      }
      if (req.method === 'DELETE' && id) {
        if (!saved.has(id)) return json(res, 404, { error: 'No editable test' })
        unlinkSync(file(id))
        saved.delete(id)
        return json(res, 200, { deleted: true })
      }
      if (req.method !== 'POST' || (id && !['predict', 'delivery'].includes(id)))
        return json(res, 405, { error: 'Unsupported method' })
      if (h['content-type'] !== 'application/json')
        return json(res, 415, { error: 'Expected JSON' })
      if (Number(h['content-length']) > maxBytes) return json(res, 413, { error: 'File too large' })
      const parts = []
      let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > maxBytes) return json(res, 413, { error: 'File too large' })
        parts.push(chunk)
      }
      let test
      try {
        const data = JSON.parse(Buffer.concat(parts).toString('utf8'))
        if (id === 'delivery') {
          if (!deliveryModel) return json(res, 404, { error: 'Delivery prediction unavailable' })
          return json(res, 200, predictDelivery(data.delivery, deliveryModel))
        }
        if (id === 'predict') {
          if (!model) return json(res, 404, { error: 'Prediction unavailable' })
          return json(res, 200, compareShot(data, model, deliveryModel))
        }
        test = validateTest(data)
      } catch {
        return json(res, 400, { error: 'Invalid test' })
      }
      if (saved.size >= 500) return json(res, 409, { error: 'Library full' })
      const key = randomUUID(),
        created = Date.now()
      const entry = summary(test, key, created)
      const temp = file(key) + '.tmp'
      writeFileSync(temp, JSON.stringify({ created, test }), { flag: 'wx', mode: 0o600 })
      renameSync(temp, file(key))
      saved.set(key, entry)
      return json(res, 201, entry)
    } catch {
      return json(res, 500, { error: 'Cannot access test storage' })
    }
  }
  handle.predictions = Boolean(model)
  return handle
}
