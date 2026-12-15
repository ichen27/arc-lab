import { build } from 'esbuild'
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  format: 'iife',
  // Escape multiline shader strings consistently for the standalone HTML.
  supported: { 'template-literal': false },
  minify: true,
  target: 'es2022',
  outfile: 'dist/app.js',
})
for (const f of ['index.html', 'style.css', 'arc.svg']) await copyFile('src/' + f, 'dist/' + f)
await copyFile(
  'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'dist/inter.woff2',
)
let credits = ''
for (const name of ['three', 'cannon-es', '@fontsource-variable/inter', 'lucide'])
  credits += name + '\n\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')) + '\n\n'
await writeFile('dist/notices.txt', credits.trimEnd() + '\n')
