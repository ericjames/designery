// The live editor. Saves to tokens/<id>.json and keeps dist/ up to date.
import { spawn } from 'node:child_process'
import { watch, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { TOKENS, build, create, homePage, ids, read, renderPage } from '../core/build.mjs'
import { get, leaves, newToken, patchJson } from '../core/system.mjs'

const clients = new Set() // { id, res }
const kind = (v) => (Array.isArray(v) ? 'list' : typeof v)

function message(id) {
  try {
    const json = read(id)
    JSON.parse(json)
    return { json }
  } catch (err) {
    return { error: `tokens/${id}.json can’t be read: ${err.message}` }
  }
}

/** A new token must look like the others in its group. A description is always allowed. */
const sameShape = (a, b) => kind(a) === kind(b) && (kind(a) !== 'object' || (a !== null && Object.keys(b).every((k) => k in a && sameShape(a[k], b[k])) && Object.keys(a).every((k) => k in b || (k === '$description' && typeof a[k] === 'string'))))

function save(id, edits) {
  const json = read(id)
  const system = JSON.parse(json)
  const paths = new Set(leaves(system))
  for (const [path, value] of edits) {
    const [, group, name] = /^tokens\/([\w-]+)\/([a-z0-9][\w-]*)$/i.exec(path) ?? []
    if (name && Object.hasOwn(system.tokens, group) && !Object.hasOwn(system.tokens[group], name)) {
      if (!sameShape(value, newToken(system, group, name))) throw new Error(`${group}.${name} has the wrong shape`)
      continue
    }
    if (typeof value === 'string' && /^samples\/(?:default|contrast|[a-z0-9][\w-]*\.[a-z0-9][\w-]*)$/i.test(path)) continue // only stored once changed
    if (!paths.has(path)) throw new Error(`${path} is no longer in tokens/${id}.json`)
    if (kind(value) !== kind(get(system, path))) throw new Error(`${path} has the wrong kind of value`)
  }
  const next = patchJson(json, edits)
  const problems = build(id, next)
  if (problems.length) throw new Error(problems.join('. '))
  writeFileSync(join(TOKENS, `${id}.json`), next)
  return next
}

const server = createServer((req, res) => {
  const reply = (status, type, body) => res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body)
  const { port } = server.address()
  const hosts = [`localhost:${port}`, `127.0.0.1:${port}`]
  // Only this page may talk to the server, not other sites open in the browser.
  if (!hosts.includes(req.headers.host) || (req.headers.origin && !hosts.includes(req.headers.origin.replace('http://', '')))) return reply(403, 'text/plain', 'Forbidden')

  const known = ids()
  const [action, id] = /^\/(events|save)\//.test(req.url) ? req.url.slice(1).split('/') : ['page', req.url.slice(1)]
  const body = (use) => {
    let text = ''
    req.on('data', (chunk) => { text += chunk; if (text.length > 1e6) req.destroy() })
    req.on('end', () => {
      try {
        reply(200, 'application/json', JSON.stringify(use(JSON.parse(text))))
      } catch (err) {
        reply(422, 'application/json', JSON.stringify({ error: err.message }))
      }
    })
  }
  const sendsJson = req.method === 'POST' && req.headers['content-type'] === 'application/json'
  if (sendsJson && req.url === '/new') return body(({ name, from }) => ({ href: `/${create(name, from)}` }))
  if (req.method === 'GET' && req.url.split('?')[0] === '/') return reply(200, 'text/html; charset=utf-8', homePage({ live: true }))
  if (!known.includes(id)) return reply(404, 'text/plain', 'Not found')

  if (req.method === 'GET' && action === 'page') {
    const { json, error } = message(id)
    return error ? reply(500, 'text/plain; charset=utf-8', error) : reply(200, 'text/html; charset=utf-8', renderPage(id, json, { live: true }))
  }
  if (req.method === 'GET' && action === 'events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
    res.write(`data: ${JSON.stringify(message(id))}\n\n`)
    const client = { id, res }
    clients.add(client)
    return req.on('close', () => clients.delete(client))
  }
  if (sendsJson && action === 'save') return body((edits) => ({ json: save(id, edits) }))
  reply(404, 'text/plain', 'Not found')
})

export function edit(first = '') {
  // Changes made in a code editor show up on the page, and dist keeps up with them.
  const timers = {}
  watch(TOKENS, (_, file) => {
    const id = file?.endsWith('.json') && file.slice(0, -5)
    if (!id) return
    clearTimeout(timers[id])
    timers[id] = setTimeout(() => {
      if (!ids().includes(id)) return
      const update = message(id)
      if (update.json) {
        try {
          const problems = build(id, update.json)
          if (problems.length) console.log(`${id} not built: ${problems.join('. ')}`)
        } catch (err) {
          return console.log(`${id} not built: ${err.message}`)
        }
      }
      for (const client of clients) if (client.id === id) client.res.write(`data: ${JSON.stringify(update)}\n\n`)
    }, 60)
  })

  let port = Number(process.env.PORT ?? 4400)
  server.on('error', (err) => {
    if (err.code !== 'EADDRINUSE') throw err
    server.listen(++port, '127.0.0.1')
  })
  server.on('listening', () => {
    const url = `http://localhost:${port}/${first}`
    console.log(`${url}\nPress Ctrl+C to stop`)
    if (!process.env.NO_OPEN) spawn({ darwin: 'open', win32: 'explorer' }[process.platform] ?? 'xdg-open', [url], { stdio: 'ignore' }).on('error', () => {})
  })
  server.listen(port, '127.0.0.1')
}
