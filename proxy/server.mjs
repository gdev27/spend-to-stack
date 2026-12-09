import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const COIN_ID = /^[a-z0-9-]{1,64}$/
const FIAT = /^(eur|gbp|usd)$/
const JUPITER_ORDER = 'https://api.jup.ag/swap/v2/order'
const JUPITER_EXECUTE = 'https://api.jup.ag/swap/v2/execute'

loadEnvFile()

const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '0.0.0.0'

function loadEnvFile() {
  const path = join(dirname(fileURLToPath(import.meta.url)), '..', '.env')
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

function coinGeckoConfig() {
  const plan = (process.env.COINGECKO_API_PLAN || 'demo').toLowerCase()
  if (plan === 'pro') {
    return { base: 'https://pro-api.coingecko.com/api/v3', header: 'x-cg-pro-api-key' }
  }
  return { base: 'https://api.coingecko.com/api/v3', header: 'x-cg-demo-api-key' }
}

function configured(name) {
  const value = process.env[name]?.trim()
  return Boolean(value && value !== 'YOUR_API_KEY')
}

function requireKey(name) {
  const value = process.env[name]?.trim()
  if (!value || value === 'YOUR_API_KEY') {
    const error = new Error(`${name} is not set on the proxy`)
    error.statusCode = 500
    throw error
  }
  return value
}

function send(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    ...extraHeaders,
  })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 1_000_000) {
        reject(Object.assign(new Error('Body too large'), { statusCode: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      if (!text) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(Object.assign(new Error('Body must be JSON'), { statusCode: 400 }))
      }
    })
    req.on('error', reject)
  })
}

function upstreamMessage(body, text, status) {
  if (body && typeof body === 'object') {
    if (typeof body.error === 'string') return body.error
    if (typeof body.error_message === 'string') return body.error_message
    if (body.status && typeof body.status.error_message === 'string') return body.status.error_message
    if (typeof body.message === 'string') return body.message
  }
  const trimmed = text.trim()
  return trimmed ? trimmed.slice(0, 300) : `Upstream ${status}`
}

async function forward(response, attribution) {
  const text = await response.text()
  let parsed = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }
  if (response.ok && parsed && typeof parsed === 'object') {
    return { body: parsed, headers: { 'x-attribution': attribution }, status: response.status }
  }
  return {
    body: { error: upstreamMessage(parsed, text, response.status) },
    headers: { 'x-attribution': attribution },
    status: response.status || 502,
  }
}

function parseCsv(value, pattern, max) {
  const items = (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (items.length === 0 || items.length > max || items.some((item) => !pattern.test(item))) return null
  return items
}

async function handlePrice(url, res) {
  const ids = parseCsv(url.searchParams.get('ids'), COIN_ID, 10)
  const vs = parseCsv(url.searchParams.get('vs_currencies') ?? url.searchParams.get('vs'), FIAT, 3)
  if (!ids || !vs) {
    send(res, 400, { error: 'ids and vs_currencies (eur, usd, gbp) are required' })
    return
  }
  const key = requireKey('COINGECKO_API_KEY')
  const { base, header } = coinGeckoConfig()
  const upstream = new URL(`${base}/simple/price`)
  upstream.searchParams.set('ids', ids.join(','))
  upstream.searchParams.set('vs_currencies', vs.join(','))
  const response = await fetch(upstream, {
    headers: { accept: 'application/json', [header]: key },
    signal: AbortSignal.timeout(20_000),
  })
  const forwarded = await forward(response, 'Data provided by CoinGecko')
  send(res, forwarded.status, forwarded.body, forwarded.headers)
}

async function handleTokenPrice(url, res) {
  const addresses = parseCsv(url.searchParams.get('addresses'), BASE58, 10)
  if (!addresses) {
    send(res, 400, { error: 'addresses must be one or more Solana mints' })
    return
  }
  const key = requireKey('COINGECKO_API_KEY')
  const { base, header } = coinGeckoConfig()
  const upstream = `${base}/onchain/simple/networks/solana/token_price/${addresses.join(',')}`
  const response = await fetch(upstream, {
    headers: { accept: 'application/json', [header]: key },
    signal: AbortSignal.timeout(20_000),
  })
  const forwarded = await forward(response, 'Data provided by CoinGecko')
  send(res, forwarded.status, forwarded.body, forwarded.headers)
}

async function handleQuote(url, res) {
  const inputMint = url.searchParams.get('inputMint') ?? ''
  const outputMint = url.searchParams.get('outputMint') ?? ''
  const amount = url.searchParams.get('amount') ?? ''
  const taker = url.searchParams.get('taker')
  const slippage = url.searchParams.get('slippageBps')
  if (!BASE58.test(inputMint) || !BASE58.test(outputMint) || !/^\d{1,20}$/.test(amount)) {
    send(res, 400, { error: 'inputMint, outputMint, and amount are required' })
    return
  }
  if (taker && !BASE58.test(taker)) {
    send(res, 400, { error: 'taker must be a Solana address' })
    return
  }
  if (slippage && (!/^\d{1,5}$/.test(slippage) || Number(slippage) > 10_000)) {
    send(res, 400, { error: 'slippageBps must be between 0 and 10000' })
    return
  }
  const key = requireKey('JUPITER_API_KEY')
  const upstream = new URL(JUPITER_ORDER)
  upstream.searchParams.set('inputMint', inputMint)
  upstream.searchParams.set('outputMint', outputMint)
  upstream.searchParams.set('amount', amount)
  if (taker) upstream.searchParams.set('taker', taker)
  if (slippage) upstream.searchParams.set('slippageBps', slippage)
  const response = await fetch(upstream, {
    headers: { accept: 'application/json', 'x-api-key': key },
    signal: AbortSignal.timeout(20_000),
  })
  const forwarded = await forward(response, 'Quote from Jupiter')
  send(res, forwarded.status, forwarded.body, forwarded.headers)
}

async function handleExecute(req, res) {
  const body = await readBody(req)
  const signedTransaction = body?.signedTransaction
  const requestId = body?.requestId
  if (typeof signedTransaction !== 'string' || typeof requestId !== 'string') {
    send(res, 400, { error: 'signedTransaction and requestId are required' })
    return
  }
  if (signedTransaction.length > 20_000 || !/^[A-Za-z0-9+/=]+$/.test(signedTransaction) || requestId.length > 200) {
    send(res, 400, { error: 'signedTransaction or requestId is invalid' })
    return
  }
  const key = requireKey('JUPITER_API_KEY')
  const response = await fetch(JUPITER_EXECUTE, {
    body: JSON.stringify({ requestId, signedTransaction }),
    headers: { accept: 'application/json', 'content-type': 'application/json', 'x-api-key': key },
    method: 'POST',
    signal: AbortSignal.timeout(30_000),
  })
  const forwarded = await forward(response, 'Quote from Jupiter')
  send(res, forwarded.status, forwarded.body, forwarded.headers)
}

async function handleNodeRequest(req, res) {
  try {
    if (req.method === 'OPTIONS') {
      send(res, 204, {})
      return
    }
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      url.pathname = url.pathname.replace(/^\/api/, '') || '/'
    }
    if (req.method === 'GET' && url.pathname === '/health') {
      send(res, 200, {
        coinGecko: configured('COINGECKO_API_KEY'),
        jupiter: configured('JUPITER_API_KEY'),
        ok: true,
        service: 'spend-to-stack',
      })
      return
    }
    if (req.method === 'GET' && url.pathname === '/price') {
      await handlePrice(url, res)
      return
    }
    if (req.method === 'GET' && url.pathname === '/token-price') {
      await handleTokenPrice(url, res)
      return
    }
    if (req.method === 'GET' && url.pathname === '/quote') {
      await handleQuote(url, res)
      return
    }
    if (req.method === 'POST' && url.pathname === '/quote') {
      await handleExecute(req, res)
      return
    }
    send(res, 404, { error: 'Not found' })
  } catch (error) {
    const status = Number(error?.statusCode) || 500
    send(res, status, { error: error instanceof Error ? error.message : 'Proxy error' })
  }
}

const server = createServer(handleNodeRequest)

const isDirect = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isDirect) {
  server.listen(port, host, () => {
    const plan = (process.env.COINGECKO_API_PLAN || 'demo').toLowerCase()
    console.log(`Spend-to-Stack proxy http://${host}:${port}`)
    console.log(`CoinGecko plan ${plan}; key ${configured('COINGECKO_API_KEY') ? 'loaded' : 'missing'}`)
    console.log(`Jupiter key ${configured('JUPITER_API_KEY') ? 'loaded' : 'missing'}`)
  })
}

export { handleNodeRequest, server }
export default handleNodeRequest
