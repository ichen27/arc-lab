import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { mountUnity } from './unity-assets.js'
import { createLibrary } from './src/private-library.js'
export function createApp(options, unityDirectory, engineFile) {
  const library = options && createLibrary(options)
  const types = {
    'index.html': 'text/html',
    'app.js': 'text/javascript',
    'style.css': 'text/css',
    'arc.svg': 'image/svg+xml',
    'inter.woff2': 'font/woff2',
    'notices.txt': 'text/plain',
  }
  const assets = new Map(
    Object.entries(types).map(([file, type]) => [
      '/' + file,
      { type, body: readFileSync(new URL('./dist/' + file, import.meta.url)) },
    ]),
  )
  if (library) {
    const index = assets.get('/index.html')
    index.body = index.body
      .toString()
      .replace(
        '<body>',
        library.predictions
          ? '<body data-library="private" data-model="enabled">'
          : '<body data-library="private">',
      )
  }
  if (unityDirectory) mountUnity(assets, unityDirectory)
  // Some delivery networks override Cache-Control on familiar file extensions.
  // A page must always run the script and stylesheet that match its markup.
  const page = assets.get('/index.html')
  const files = ['app.js', 'style.css', 'arc.svg', 'inter.woff2']
  if (library && engineFile) {
    assets.set('/engine.js', { type: 'text/javascript', body: readFileSync(engineFile) })
    files.push('engine.js')
    page.body = page.body.replace(
      '<script defer src="app.js">',
      '<script defer src="engine.js"></script><script defer src="app.js">',
    )
  }
  const digest = createHash('sha256')
  for (const file of files) digest.update(file).update(assets.get('/' + file).body)
  const base = '/assets/' + digest.digest('hex').slice(0, 24) + '/'
  for (const file of files) {
    const url = base + file
    assets.set(url, assets.get('/' + file))
    page.body = page.body.toString().replaceAll('="' + file + '"', '="' + url + '"')
  }
  const scripts = unityDirectory
    ? "script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; "
    : ''
  assets.set('/health', { type: 'text/plain', body: 'OK' })
  return createServer((req, res) => {
    const path = req.url.split('?')[0]
    if (library && (path === '/api/tests' || path.startsWith('/api/tests/')))
      return library(req, res, path)
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' })
      res.end()
      return
    }
    const asset = assets.get(path === '/' ? '/index.html' : path)
    if (!asset) {
      res.writeHead(404)
      res.end()
      return
    }
    const compressed =
      asset.gzip &&
      req.headers['accept-encoding']
        ?.split(',')
        .some((token) => /^gzip(?:\s*;\s*q=(?!0(?:\.0*)?$)[.0-9]+)?$/i.test(token.trim()))
    const body = compressed ? asset.gzip : asset.body
    res.writeHead(200, {
      ...(asset.gzip && { Vary: 'Accept-Encoding' }),
      ...(compressed && { 'Content-Encoding': 'gzip' }),
      'Content-Length': Buffer.byteLength(body),
      'Content-Type': asset.type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': asset.gzip ? 'private, max-age=31536000, immutable' : 'no-cache',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        scripts +
        "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; object-src 'none'; frame-ancestors 'self' https://apps.chenagent.com",
    })
    res.end(body)
  })
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 8962)
  const origin = process.argv.find((a) => a.startsWith('--private-library='))?.split('=')[1]
  if (origin && host !== '127.0.0.1') throw Error('Private library requires a loopback listener')
  createApp(
    origin ? { origin, dataDir: process.env.APP_DATA_DIR } : undefined,
    process.env.ARC_UNITY_DIR,
    process.argv.find((a) => a.startsWith('--engine='))?.slice(9),
  ).listen(port, host, () => console.log('Arc Lab listening at http://' + host + ':' + port))
}
