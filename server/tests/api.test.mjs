import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

// Runs the REAL server entry file against:
//  - a tiny in-memory PostgREST look-alike (Supabase)
//  - a tiny S3 look-alike (R2)
// so routing, auth gating, CORS and the upload/delete flow are exercised end to end.

const sha = (t) => createHash('sha256').update(t).digest('hex')
const ADMIN = 'a'.repeat(64), CUSTOMER = 'c'.repeat(64)
const sessions = {
  [sha(ADMIN)]: { id: 'a1', name: 'Admin', email: 'a@x.com', role: 'admin', created_at: new Date().toISOString() },
  [sha(CUSTOMER)]: { id: 'c1', name: 'Cust', email: 'c@x.com', role: 'customer', created_at: new Date().toISOString() },
}

const products = []
const dbLog = []
const s3 = { puts: [], deletes: [] }
const PUBLIC = 'https://cdn.test.example.com'

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
const readAll = async (req) => { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c) }

function filterRows(rows, params) {
  let out = rows
  for (const col of ['id', 'slug', 'status', 'category']) {
    const v = params.get(col)
    if (v?.startsWith('eq.')) out = out.filter((r) => r[col] === v.slice(3))
  }
  const or = params.get('or')
  if (or) {
    const term = or.match(/name\.ilike\.\*(.*?)\*,/)[1].toLowerCase()
    out = out.filter((r) => r.name.toLowerCase().includes(term) || r.description.toLowerCase().includes(term))
  }
  return out
}

const mockSupabase = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const table = url.pathname.replace('/rest/v1/', '')
  const body = ['POST', 'PATCH'].includes(req.method) ? JSON.parse((await readAll(req)).toString() || '{}') : null
  dbLog.push({ method: req.method, table, query: Object.fromEntries(url.searchParams), body })
  const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(data === null ? '' : JSON.stringify(data)) }

  if (table === 'app_users') return json(200, url.searchParams.get('role') === 'eq.admin' ? [{ id: 'a1' }] : [])
  if (table === 'app_email_tokens') return json(204, null)
  if (table === 'app_sessions') {
    if (req.method !== 'GET') return json(204, null)
    const hash = url.searchParams.get('token_hash').slice(3)
    const user = sessions[hash]
    return json(200, user ? [{ token_hash: hash, user_id: user.id, expires_at: '2999-01-01T00:00:00Z', app_users: user }] : [])
  }
  if (table === 'app_products') {
    if (req.method === 'GET') {
      let rows = filterRows(products, url.searchParams)
      const order = url.searchParams.get('order') || 'created_at.desc'
      const [col, dir] = order.split('.')
      rows = [...rows].sort((a, b) => (a[col] > b[col] ? 1 : -1) * (dir === 'desc' ? -1 : 1))
      const off = Number(url.searchParams.get('offset') || 0)
      return json(200, rows.slice(off, off + Number(url.searchParams.get('limit') || 1000)))
    }
    if (req.method === 'POST') {
      if (products.some((p) => p.slug === body.slug)) return json(409, { code: '23505', message: 'duplicate key value violates unique constraint "app_products_slug_key"' })
      const now = new Date(Date.now() + products.length).toISOString()
      const row = { description: '', sizes: ['One size'], images: [], stock: 0, badge: null, compare_at: null, status: 'draft', created_at: now, updated_at: now, ...body }
      products.push(row)
      return json(201, [row])
    }
    if (req.method === 'PATCH') {
      const rows = filterRows(products, url.searchParams)
      if (body.slug && products.some((p) => p.slug === body.slug && !rows.includes(p))) return json(409, { code: '23505', message: 'duplicate key' })
      rows.forEach((r) => Object.assign(r, body))
      return json(200, rows)
    }
    if (req.method === 'DELETE') {
      for (const r of filterRows(products, url.searchParams)) products.splice(products.indexOf(r), 1)
      return json(204, null)
    }
  }
  json(404, { message: 'not mocked' })
})

const mockS3 = createServer(async (req, res) => {
  const body = await readAll(req)
  const path = new URL(req.url, 'http://x').pathname // the SDK adds ?x-id=PutObject etc.
  if (req.method === 'PUT') { s3.puts.push({ path, headers: req.headers, body }); res.writeHead(200, { ETag: '"abc"' }); return res.end() }
  if (req.method === 'DELETE') { s3.deletes.push(path); res.writeHead(204); return res.end() }
  res.writeHead(405); res.end()
})

let child, base
const call = (path, { method = 'GET', token, headers = {}, body, json } = {}) =>
  fetch(base + path, {
    method,
    headers: { Origin: 'http://localhost:5173', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: json ? JSON.stringify(json) : body,
  })

before(async () => {
  const [dbPort, s3Port] = [await listen(mockSupabase), await listen(mockS3)]
  const appPort = 4100 + Math.floor(Math.random() * 800)
  base = `http://127.0.0.1:${appPort}`
  child = spawn(process.execPath, [fileURLToPath(new URL('../index.js', import.meta.url))], {
    env: {
      PATH: process.env.PATH, PORT: String(appPort), FRONTEND_ORIGIN: 'http://localhost:5173',
      SUPABASE_URL: `http://127.0.0.1:${dbPort}`, SUPABASE_SECRET_KEY: 'sb_secret_test',
      R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY_ID: 'key', R2_SECRET_ACCESS_KEY: 'secret', R2_BUCKET: 'badoo',
      R2_PUBLIC_URL: PUBLIC, R2_ENDPOINT: `http://127.0.0.1:${s3Port}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let err = ''
  child.stderr.on('data', (d) => { err += d })
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => { if (String(d).includes('listening')) resolve() })
    child.on('exit', (code) => reject(new Error(`server exited (${code}): ${err}`)))
    setTimeout(() => reject(new Error(`server did not start: ${err}`)), 8000)
  })
})

after(() => { child?.kill(); mockSupabase.close(); mockS3.close() })

const photo = () => sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#fff' } })
  .composite([{ input: { create: { width: 300, height: 600, channels: 3, background: '#111' } }, left: 200, top: 250 }]).jpeg().toBuffer()

let imageUrl, productId, slug

test('existing routes still work and DELETE is allowed by CORS', async () => {
  assert.equal((await call('/api/health')).status, 200)
  const pre = await call('/api/admin/products', { method: 'OPTIONS' })
  assert.equal(pre.status, 204)
  assert.match(pre.headers.get('access-control-allow-methods'), /DELETE/)
  assert.equal((await call('/api/nope')).status, 404)
})

test('admin routes need an admin session', async () => {
  for (const [path, method] of [['/api/admin/products', 'GET'], ['/api/admin/products', 'POST'], ['/api/admin/uploads', 'POST'], [`/api/admin/products/${randomUUID()}`, 'DELETE']]) {
    assert.equal((await call(path, { method })).status, 401, `${method} ${path} anonymous`)
    assert.equal((await call(path, { method, token: CUSTOMER })).status, 403, `${method} ${path} customer`)
  }
})

test('verify-payment route is available but not implemented', async () => {
  const path = `/api/admin/orders/${randomUUID()}/verify-payment`
  assert.equal((await call(path, { method: 'POST' })).status, 401)
  assert.equal((await call(path, { method: 'POST', token: CUSTOMER })).status, 403)
  assert.equal((await call(path, { method: 'POST', token: ADMIN })).status, 501)
})

test('upload: rejects wrong type, junk, and tiny images', async () => {
  assert.equal((await call('/api/admin/uploads', { method: 'POST', token: ADMIN, headers: { 'Content-Type': 'text/plain' }, body: 'hi' })).status, 415)
  assert.equal((await call('/api/admin/uploads', { method: 'POST', token: ADMIN, headers: { 'Content-Type': 'image/jpeg' }, body: 'not an image' })).status, 400)
  const tiny = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#fff' } }).jpeg().toBuffer()
  const res = await call('/api/admin/uploads', { method: 'POST', token: ADMIN, headers: { 'Content-Type': 'image/jpeg' }, body: tiny })
  assert.equal(res.status, 400)
  assert.match((await res.json()).error, /too small/i)
  assert.equal(s3.puts.length, 0)
})

test('upload: normalises the photo and stores it in R2', async () => {
  const res = await call('/api/admin/uploads', { method: 'POST', token: ADMIN, headers: { 'Content-Type': 'image/jpeg' }, body: await photo() })
  assert.equal(res.status, 201)
  imageUrl = (await res.json()).url
  assert.match(imageUrl, new RegExp(`^${PUBLIC}/products/[0-9a-f-]{36}\\.webp$`))
  assert.equal(s3.puts.length, 1)
  const put = s3.puts[0]
  assert.match(put.path, /^\/badoo\/products\/[0-9a-f-]{36}\.webp$/)
  assert.equal(put.headers['content-type'], 'image/webp')
  assert.match(put.headers['cache-control'], /immutable/)
  assert.deepEqual(Object.keys(put.headers).filter((h) => h.startsWith('x-amz-checksum') || h.startsWith('x-amz-sdk-checksum')), [], 'no SDK checksum headers')
  const meta = await sharp(put.body).metadata()
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 1000, 1250])
})

test('create: validation', async () => {
  const bad = async (patch, re) => {
    const res = await call('/api/admin/products', { method: 'POST', token: ADMIN, json: { name: 'Tee', category: 'Apparel', price: 1000, ...patch } })
    assert.equal(res.status, 400, JSON.stringify(patch))
    if (re) assert.match((await res.json()).error, re)
  }
  await bad({ price: -5 }, /price/i)
  await bad({ price: 10.5 }, /price/i)
  await bad({ category: 'Hats' }, /category/i)
  await bad({ name: 'x' }, /name/i)
  await bad({ compareAt: 500 }, /compare/i)
  await bad({ badge: 'Hot' }, /badge/i)
  await bad({ sizes: [] }, /sizes/i)
  await bad({ images: ['https://evil.example.com/a.jpg'] }, /images/i)
  await bad({ status: 'active' }, /image/i)
  await bad({ slug: 'Not A Slug' }, /slug/i)
  assert.equal(products.length, 0)
})

test('create: product, auto slug, suffix on clash, 409 on explicit clash', async () => {
  const input = { name: 'BW Signature Shirt', category: 'Apparel', price: 27500, compareAt: 32000, sizes: ['S', 'M', 'L'], stock: 12, badge: 'New', images: [imageUrl], description: 'Embroidered.' }
  const res = await call('/api/admin/products', { method: 'POST', token: ADMIN, json: input })
  assert.equal(res.status, 201)
  const { product } = await res.json()
  productId = product.id; slug = product.slug
  assert.equal(slug, 'bw-signature-shirt')
  assert.deepEqual([product.price, product.compareAt, product.status, product.image], [27500, 32000, 'draft', imageUrl])

  const second = await (await call('/api/admin/products', { method: 'POST', token: ADMIN, json: input })).json()
  assert.equal(second.product.slug, 'bw-signature-shirt-2')

  const clash = await call('/api/admin/products', { method: 'POST', token: ADMIN, json: { ...input, slug: 'bw-signature-shirt' } })
  assert.equal(clash.status, 409)
  assert.match((await clash.json()).error, /slug/i)
})

test('public API only shows live products', async () => {
  let list = await (await call('/api/products')).json()
  assert.equal(list.products.length, 0, 'drafts hidden')
  assert.equal((await call(`/api/products/${slug}`)).status, 404, 'draft not reachable by slug')

  const patch = await call(`/api/admin/products/${productId}`, { method: 'PATCH', token: ADMIN, json: { status: 'active' } })
  assert.equal(patch.status, 200)

  list = await (await call('/api/products')).json()
  assert.deepEqual(list.products.map((p) => p.slug), [slug])
  assert.equal(list.hasMore, false)
  const one = await call(`/api/products/${slug}`)
  assert.equal(one.status, 200)
  assert.match(one.headers.get('cache-control'), /max-age=30/)
  assert.equal((await one.json()).product.name, 'BW Signature Shirt')

  const q = dbLog.filter((l) => l.table === 'app_products' && l.method === 'GET').at(-2).query
  assert.deepEqual([q.status, q.order, q.limit], ['eq.active', 'created_at.desc', '25'])
})

test('public list: category, search, sort, paging', async () => {
  await (await call('/api/admin/products', { method: 'POST', token: ADMIN, json: { name: 'Orbit Watch', category: 'Accessories', price: 89000, status: 'active', images: [imageUrl] } })).json()
  const get = async (qs) => (await call(`/api/products?${qs}`)).json()
  assert.deepEqual((await get('category=Accessories')).products.map((p) => p.name), ['Orbit Watch'])
  assert.deepEqual((await get('q=orbit')).products.map((p) => p.name), ['Orbit Watch'])
  assert.deepEqual((await get('sort=price-desc')).products.map((p) => p.price), [89000, 27500])
  const paged = await get('limit=1')
  assert.equal(paged.products.length, 1)
  assert.equal(paged.hasMore, true)
  // hostile search text must not reach the PostgREST filter syntax
  const evil = await call('/api/products?q=' + encodeURIComponent('x),status.eq.draft,(name.ilike.*'))
  assert.equal(evil.status, 200)
  const sent = dbLog.filter((l) => l.table === 'app_products' && l.method === 'GET').at(-1).query.or
  assert.doesNotMatch(sent.slice(1, -1).replace(/^name\.ilike\.\*.*?\*,description\.ilike\.\*.*?\*$/, ''), /./, `or-filter shape intact: ${sent}`)
  assert.doesNotMatch(sent, /status\.eq/)
})

test('update: validation, and replacing the image deletes the old one from R2', async () => {
  const path = `/api/admin/products/${productId}`
  assert.equal((await call(path, { method: 'PATCH', token: ADMIN, json: { compareAt: 100 } })).status, 400)
  assert.equal((await call(path, { method: 'PATCH', token: ADMIN, json: { images: [] } })).status, 400, 'live product cannot lose all photos')

  const up = await (await call('/api/admin/uploads', { method: 'POST', token: ADMIN, headers: { 'Content-Type': 'image/jpeg' }, body: await photo() })).json()
  const res = await call(path, { method: 'PATCH', token: ADMIN, json: { images: [up.url], price: 25000, sizes: ['M', 'M', 'L'] } })
  assert.equal(res.status, 200)
  const { product } = await res.json()
  assert.deepEqual([product.price, product.image, product.sizes], [25000, up.url, ['M', 'L']])
  assert.equal(s3.deletes.length, 1)
  assert.equal(s3.deletes[0], `/badoo/${imageUrl.slice(PUBLIC.length + 1)}`)
  imageUrl = up.url

  assert.equal((await call(`/api/admin/products/${randomUUID()}`, { method: 'PATCH', token: ADMIN, json: { price: 1 } })).status, 404)
  assert.equal((await call('/api/admin/products/not-a-uuid', { method: 'PATCH', token: ADMIN, json: { price: 1 } })).status, 404)
})

test('admin list sees drafts; delete removes the product and its photos', async () => {
  const all = await (await call('/api/admin/products', { token: ADMIN })).json()
  assert.ok(all.products.some((p) => p.status === 'draft'))
  const drafts = await (await call('/api/admin/products?status=draft', { token: ADMIN })).json()
  assert.ok(drafts.products.every((p) => p.status === 'draft'))

  const before = s3.deletes.length
  const del = await call(`/api/admin/products/${productId}`, { method: 'DELETE', token: ADMIN })
  assert.equal(del.status, 200)
  assert.equal(s3.deletes.length, before + 1)
  assert.equal(s3.deletes.at(-1), `/badoo/${imageUrl.slice(PUBLIC.length + 1)}`)
  assert.equal((await call(`/api/products/${slug}`)).status, 404)
  assert.equal((await call(`/api/admin/products/${productId}`, { method: 'DELETE', token: ADMIN })).status, 404)
})
