// Inline all game dependencies, including the elevation model, for file:// playback.
import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
const { output } = await build({
  configFile: false,
  base: './',
  build: {
    write: false,
    assetsInlineLimit: () => true,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const file = (ext) => output.find((o) => o.fileName.endsWith(ext))
const page = file('.html')
  .source.replaceAll(
    './' + file('.svg').fileName,
    'data:image/svg+xml;base64,' + Buffer.from(file('.svg').source).toString('base64'),
  )
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + file('.css').source + '</style>')
  .replace(
    /<script type="module"[^>]+><\/script>/,
    () => '<script type="module">' + file('.js').code.replaceAll('</script', '<\\/script') + '</script>',
  )
if (output.length !== 4 || /<(?:script|link|img)[^>]+(?:href|src)="(?!data:)/.test(page))
  throw new Error('Unexpected external asset')
const credits = await readFile('public/credits.txt', 'utf-8')
const license = await readFile('LICENSE', 'utf-8')
for (const model of ['skier', 'forest', 'wildlife']) {
  const bytes = await readFile('src/assets/models/' + model + '.glb')
  if (!page.includes(bytes.toString('base64'))) throw new Error('Missing inline ' + model + ' model')
}
await writeFile('Glacier-Rush.html', page + '\n<!--\n' + credits + '\n' + license + '\n-->\n')
console.log('Wrote Glacier-Rush.html')
