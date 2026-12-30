// Local read-only static file host. Board content stays in the browser.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const port = Number(process.env.PORT || 4187)
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.html': 'text/html',
  '.txt': 'text/plain',
}
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0].replace(/^\/$/, '/index.html')
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  if (!/^\/(assets\/)?[\w-]+\.[\w]+$/.test(path) || !types[extname(path)])
    return res.writeHead(404).end()
  try {
    const data = await readFile(new URL('./dist' + path, import.meta.url))
    res.writeHead(200, {
      'Content-Type': types[extname(path)],
      'Cache-Control': path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'The local port is busy. Check whether the board is already running.'
      : error.message,
  )
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () =>
  console.log('The Fabric Board is ready at http://127.0.0.1:' + port + '/'),
)
