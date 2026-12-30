// Produce the static build and a self-contained offline edition from the same assets.
import { readFileSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
const read = (path) => readFileSync(new URL(path, import.meta.url))
const dist = (path) => read('./dist/' + path.replace(/^\//, ''))
const mime = {
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}
const uri = (path) => 'data:' + mime[extname(path)] + ';base64,' + dist(path).toString('base64')
const licenses = [
  'dancing-script',
  'kalam',
  'playfair-display',
  'space-mono',
  'pacifico',
  'permanent-marker',
  'quicksand',
  'bebas-neue',
  'amatic-sc',
  'courgette',
  'dm-sans',
  'caveat',
  'eb-garamond',
  'inter',
  'roboto',
  'poppins',
  'montserrat',
  'lato',
  'merriweather',
]
  .map((name) => read('./node_modules/@fontsource/' + name + '/LICENSE').toString())
  .join('\n\n')
  .replace(/[ \t]+$/gm, '')
writeFileSync('./dist/font-licenses.txt', licenses)
let html = dist('index.html').toString()
html = html
  .replace('href="/pin.svg"', () => `href="${uri('pin.svg')}"`)
  .replace(
    /<script type="module" crossorigin src="([^"]+)"><\/script>/,
    (_, file) =>
      `<script type="module">${dist(file)
        .toString()
        .replace(/<\/script/gi, '<\\/script')}</script>`,
  )
  .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, (_, file) => {
    const css = dist(file)
      .toString()
      .replace(/url\(["']?(\/[^)"']+)["']?\)/g, (_, path) => `url("${uri(path)}")`)
    return `<style>${css}</style>`
  })
if (html.includes('crossorigin') || html.includes('url(/') || html.includes('src="/assets/'))
  throw Error('Unbundled application asset')
html = html.replace('</head>', () => `<!--\n${licenses.replaceAll('--', '- -')}\n-->\n</head>`)
writeFileSync('./dist/The Fabric Board.html', html)
// Both the GitHub project URL and the offline file must work without a
// server-side build step or origin-relative asset paths.
if (/<(?:script|link)\b[^>]*\b(?:src|href)=["'](?!data:)/i.test(html))
  throw Error('The Pages entry still references external assets')
writeFileSync('./index.html', html)
writeFileSync('./The Fabric Board.html', html)
