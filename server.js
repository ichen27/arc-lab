import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
export function createApp() {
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
  assets.set('/health', { type: 'text/plain', body: 'OK' })
  return createServer((req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' })
      res.end()
      return
    }
    const path = req.url.split('?')[0]
    const asset = assets.get(path === '/' ? '/index.html' : path)
    if (!asset) {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, {
      'Content-Type': asset.type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; object-src 'none'; frame-ancestors 'self' https://apps.chenagent.com",
    })
    res.end(asset.body)
  })
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 8962)
  createApp().listen(port, host, () =>
    console.log('Arc Lab listening at http://' + host + ':' + port),
  )
}
