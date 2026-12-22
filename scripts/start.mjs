import http from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { readFile } from 'node:fs/promises'
import { launch, root, state } from './gateway.mjs'
import { assignment } from './workflow.mjs'

const port = Number(process.env.PORT || 4173)
const site = resolve(root, 'dist')
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.gz': 'application/gzip',
}
let queue = Promise.resolve()
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  )
  res.setHeader('Cache-Control', 'no-store')
  const host = req.headers.host
  if (
    !['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== 'http://' + host)
  ) {
    res.writeHead(403).end()
    return
  }
  if (req.url === '/api') {
    res.setHeader('Content-Type', 'application/json')
    try {
      if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
        throw new Error('Expected JSON.')
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 32000) throw new Error('Run exceeds 32 KB.')
      }
      const data = JSON.parse(body)
      const op = queue.then(() => assignment(data.action, data))
      queue = op.catch(() => {})
      const result = await op
      res.end(JSON.stringify(result))
    } catch (error) {
      console.error('Dispatch:', error.message)
      res.writeHead(400).end(JSON.stringify({ error: error.message.slice(0, 240) }))
    }
    return
  }
  try {
    const pathname = new URL(req.url, 'http://' + host).pathname
    const file = resolve(site, pathname === '/' ? 'index.html' : '.' + pathname)
    if (!file.startsWith(site + sep) || !mime[extname(file)] || req.method !== 'GET') throw new Error()
    const bytes = await readFile(file)
    res.setHeader('Content-Type', mime[extname(file)])
    res.end(bytes)
  } catch {
    res.writeHead(404).end('Not found')
  }
})
if (process.argv.includes('--dev')) {
  const { build } = await import('vite')
  await build({ build: { watch: {} } })
}
console.log('Starting isolated OpenClaw Gateway… Logs in ' + state + '/gateway.log')
await launch()
server.listen(port, '127.0.0.1', () => console.log('Relay is ready at http://127.0.0.1:' + port))
