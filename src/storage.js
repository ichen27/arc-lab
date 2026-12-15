import { summary } from './summary.js'
import { validateTest } from '../packages/physics/contract.js'

export const privateLibrary = document.body.dataset.library === 'private'

async function request(id = '', method = 'GET', data, signal) {
  const response = await fetch('/api/tests' + (id ? '/' + encodeURIComponent(id) : ''), {
    method,
    signal,
    mode: 'same-origin',
    redirect: 'error',
    headers: { 'X-Arc-Lab': '1', ...(data && { 'Content-Type': 'application/json' }) },
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!response.ok)
    throw Error(
      response.status === 404
        ? 'Test unavailable. Refresh the library.'
        : 'Cannot access the private library. Check your connection and sign-in.',
    )
  return response.json()
}

// The portable build stays entirely on this device, even when served over HTTP.
let db
async function local(action, write = false) {
  if (!db)
    db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('arc-lab-tests', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('tests', { keyPath: 'id' })
      open.onerror = () => reject(open.error)
      open.onsuccess = () => resolve(open.result)
    })
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tests', write ? 'readwrite' : 'readonly')
    const result = action(tx.objectStore('tests'))
    tx.oncomplete = () => resolve(result.result)
    tx.onabort = () => reject(tx.error || Error('Browser storage unavailable.'))
  })
}
export async function listTests() {
  if (privateLibrary) return request()
  const rows = await local((store) => store.getAll())
  return { saved: rows.map(({ id, created, test }) => summary(test, id, created)), archive: [] }
}
export async function readTest(id) {
  if (privateLibrary) return validateTest(await request(id))
  const row = await local((store) => store.get(id))
  if (!row) throw Error('This test is no longer available in this browser.')
  return validateTest(row.test)
}
export async function saveTest(data) {
  const test = validateTest(data)
  if (privateLibrary) return request('', 'POST', test)
  const id = crypto.randomUUID()
  const created = Date.now()
  await local((store) => store.add({ id, created, test }), true)
  return summary(test, id, created)
}
export function deleteTest(id) {
  return privateLibrary ? request(id, 'DELETE') : local((store) => store.delete(id), true)
}

export async function predict(data, signal) {
  if (!privateLibrary) throw Error('Predictions require the private model.')
  try {
    return validateTest(await request('predict', 'POST', data, signal))
  } catch {
    throw Error(
      'Prediction unavailable. Check the launch settings and private connection, or exit prediction mode.',
    )
  }
}

export async function requestDelivery(delivery) {
  if (!privateLibrary) throw Error('The delivery model requires the private library.')
  try {
    return await request('delivery', 'POST', { delivery })
  } catch {
    throw Error(
      'Cannot predict this club delivery. Check the delivery ranges and private connection.',
    )
  }
}

export function requestAero() {
  if (!privateLibrary) throw Error('Historical fit unavailable.')
  return request('aero')
}
