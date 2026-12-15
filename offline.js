import { readFileSync, writeFileSync } from 'node:fs'
function data(file, mime) {
  return 'data:' + mime + ';base64,' + readFileSync('dist/' + file).toString('base64')
}
const styles = readFileSync('dist/style.css', 'utf8').replaceAll(
  'inter.woff2',
  data('inter.woff2', 'font/woff2'),
)
const script = readFileSync('dist/app.js', 'utf8').replaceAll('</script', '<\\/script')
const html = readFileSync('dist/index.html', 'utf8')
  .replace(/<link[^>]+rel="preload"[^>]*>/g, '')
  .replaceAll('arc.svg', data('arc.svg', 'image/svg+xml'))
  .replace(/<link[^>]+rel="stylesheet"[^>]*>/, () => '<style>' + styles + '</style>')
  .replace(/<script[^>]+src="app.js"[^>]*><\/script>/, '')
  .replace(
    'href="notices.txt"',
    'download="notices.txt" href="' + data('notices.txt', 'text/plain') + '"',
  )
  .replace('</body>', () => '<script>' + script + '</script></body>')
writeFileSync('examples/arc-lab.html', html.replace(/^[ 	]+$/gm, ''))
