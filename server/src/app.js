import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { solar360Integration } from './solar360Integration.js'

const FUNCTIONS = { '/functions/solar360Integration': solar360Integration }

function toRequest(req) {
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  return new Request(new URL(req.url, 'http://localhost'), {
    method: req.method,
    headers: Object.entries(req.headersDistinct).flatMap(([name, values]) =>
      values.map((value) => [name, value]),
    ),
    ...(hasBody && { body: Readable.toWeb(req), duplex: 'half' }),
  })
}

export const app = createServer(async (req, res) => {
  let response
  try {
    const handler = FUNCTIONS[req.url.split('?')[0]]
    response = handler
      ? await handler(toRequest(req))
      : Response.json({ ok: false, code: 'not_found' }, { status: 404 })
  } catch (error) {
    console.error('Request failed', error.name)
    response = Response.json({ ok: false, code: 'bad_request' }, { status: 400 })
  }
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(await response.text())
})
