import { randomUUID } from 'node:crypto'
import { normaliseImage } from './image.js'

// Edit this list if you add or rename categories (keep it in sync with the storefront).
export const CATEGORIES = ['Apparel', 'Cap', 'Tops', 'Jerseys', 'Footwear', 'Bags', 'Accessories']
const STATUSES = ['draft', 'active', 'archived']
const BADGES = ['New', 'Sale']
const SORTS = { newest: 'created_at.desc', 'price-asc': 'price.asc', 'price-desc': 'price.desc' }
const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

const fail = (status, message) => Object.assign(new Error(message), { status })

export const toProduct = (row) => row && ({
  id: row.id, slug: row.slug, name: row.name, description: row.description, category: row.category,
  price: row.price, compareAt: row.compare_at, sizes: row.sizes, availableColors: row.available_colors ?? [], images: row.images, image: row.images?.[0] ?? null,
  stock: row.stock, badge: row.badge, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at,
})  

export function slugify(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/g, '')
}

const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max

// Validates a create (full) or update (partial) body and returns database columns.
export function parseProductInput(body, { partial = false, publicUrl = null } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail(400, 'Product details must be an object.')
  const out = {}
  const has = (key) => Object.hasOwn(body, key)
  const need = (key) => { if (!partial && !has(key)) throw fail(400, `"${key}" is required.`); return has(key) }

  if (need('name')) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 120) throw fail(400, 'Name must be 2 to 120 characters.')
    out.name = body.name.trim()
  }
  if (has('description')) {
    if (typeof body.description !== 'string' || body.description.length > 4000) throw fail(400, 'Description must be text up to 4000 characters.')
    out.description = body.description.trim()
  }
  if (need('category')) {
    if (!CATEGORIES.includes(body.category)) throw fail(400, `Category must be one of: ${CATEGORIES.join(', ')}.`)
    out.category = body.category
  }
  if (need('price')) {
    if (!isInt(body.price, 0, 100_000_000)) throw fail(400, 'Price must be a whole number of naira.')
    out.price = body.price
  }
  if (has('compareAt')) {
    if (body.compareAt !== null && !isInt(body.compareAt, 1, 100_000_000)) throw fail(400, 'Original price must be a whole number of naira, or left blank.')
    out.compare_at = body.compareAt
  }
  if (has('sizes')) {
    const ok = Array.isArray(body.sizes) && body.sizes.length >= 1 && body.sizes.length <= 20
      && body.sizes.every((s) => typeof s === 'string' && s.trim().length >= 1 && s.trim().length <= 20)
    if (!ok) throw fail(400, 'Sizes must be a list of 1 to 20 short labels.')
    out.sizes = [...new Set(body.sizes.map((s) => s.trim()))]
  }
  if (has('availableColors')) {
    const ok = Array.isArray(body.availableColors) && body.availableColors.length <= 16
      && body.availableColors.every((color) => typeof color === 'string' && color.trim().length >= 1 && color.trim().length <= 30)
    if (!ok) throw fail(400, 'Available colors must be a list of up to 16 short color names.')
    out.available_colors = [...new Set(body.availableColors.map((color) => color.trim()))]
  }
  if (has('images')) {
    const ok = Array.isArray(body.images) && body.images.length <= 8
      && body.images.every((u) => typeof u === 'string' && publicUrl && u.startsWith(`${publicUrl}/`))
    if (!ok) throw fail(400, 'Images must be up to 8 URLs returned by the upload endpoint.')
    out.images = [...new Set(body.images)]
  }
  if (has('stock')) {
    if (!isInt(body.stock, 0, 1_000_000)) throw fail(400, 'Stock must be a whole number.')
    out.stock = body.stock
  }
  if (has('badge')) {
    if (body.badge !== null && !BADGES.includes(body.badge)) throw fail(400, 'Badge must be "New", "Sale" or null.')
    out.badge = body.badge
  }
  if (has('status')) {
    if (!STATUSES.includes(body.status)) throw fail(400, `Status must be one of: ${STATUSES.join(', ')}.`)
    out.status = body.status
  }
  if (has('slug')) {
    if (typeof body.slug !== 'string' || body.slug.length > 80 || !SLUG.test(body.slug)) throw fail(400, 'Slug may only contain lowercase letters, numbers and hyphens.')
    out.slug = body.slug
  }
  if (out.compare_at != null && out.price != null && out.compare_at <= out.price) throw fail(400, 'Compare-at price must be higher than the price.')
  if (!partial && out.status === 'active' && !out.images?.length) {
    throw fail(400, 'Add at least one image before setting a product live.')
  }
  return out
}

async function readRaw(req, limit) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) throw fail(413, `Image is too large. The limit is ${limit / 1024 / 1024}MB.`)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

// Pass in the helpers from the main server file; returns an async handler: (req, res, url) => handled?
export function createProductRoutes({ dbRequest, send, readBody, requireRole, storage }) {
  const publicUrl = storage?.publicUrl ?? null

  // PostgREST exposes a technical schema-cache error when the product migration
  // has not been applied yet. Turn it into a clear setup message for the UI.
  const productDbRequest = async (...args) => {
    try {
      return await dbRequest(...args)
    } catch (error) {
      const message = String(error?.message ?? '')
      if (error?.code === 'PGRST205' || (message.includes('app_products') && message.toLowerCase().includes('schema cache'))) {
        throw fail(503, 'The product catalogue is not set up yet. Please ask your administrator to apply the products migration in Supabase, then try again.')
      }
      throw error
    }
  }

  const removeImages = async (urls) => {
    if (!storage) return
    for (const url of urls) {
      const key = storage.keyFromUrl(url)
      if (!key) continue
      try { await storage.remove(key) } catch (error) { console.error(`Could not delete image ${key}:`, error) }
    }
  }

  const getById = async (id) => {
    const rows = await productDbRequest('app_products', { query: { select: '*', id: `eq.${id}`, limit: '1' } })
    return rows?.[0] || null
  }

  const conflictToSlugError = (error) => {
    if (error.code === '23505') throw fail(409, 'A product with this URL slug already exists.')
    throw error
  }

  async function list(url, { adminView }) {
    const q = url.searchParams
    const limit = Math.min(Math.max(parseInt(q.get('limit') ?? '24', 10) || 24, 1), 100)
    const offset = Math.max(parseInt(q.get('offset') ?? '0', 10) || 0, 0)
    const query = { select: '*', order: SORTS[q.get('sort')] ?? SORTS.newest, limit: String(limit + 1), offset: String(offset) }
    if (adminView) {
      if (STATUSES.includes(q.get('status'))) query.status = `eq.${q.get('status')}`
    } else {
      query.status = 'eq.active'
    }
    if (CATEGORIES.includes(q.get('category'))) query.category = `eq.${q.get('category')}`
    const term = (q.get('q') ?? '').replace(/[^\p{L}\p{N} '-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (term) query.or = `(name.ilike.*${term}*,description.ilike.*${term}*)`
    const rows = (await productDbRequest('app_products', { query })) || []
    return { products: rows.slice(0, limit).map(toProduct), hasMore: rows.length > limit }
  }

  async function create(body) {
    const input = parseProductInput(body, { publicUrl })
    const explicitSlug = Boolean(input.slug)
    const base = input.slug || slugify(input.name) || `product-${randomUUID().slice(0, 8)}`
    for (let attempt = 1; attempt <= 6; attempt++) {
      const slug = attempt === 1 ? base : `${base.slice(0, 74)}-${attempt}`
      try {
        const rows = await productDbRequest('app_products', { method: 'POST', returning: true, body: { id: randomUUID(), ...input, slug } })
        return toProduct(rows[0])
      } catch (error) {
        if (error.code === '23505' && !explicitSlug && attempt < 6) continue
        conflictToSlugError(error)
      }
    }
  }

  async function update(id, body) {
    const existing = await getById(id)
    if (!existing) throw fail(404, 'Product not found.')
    const input = parseProductInput(body, { partial: true, publicUrl })
    const price = input.price ?? existing.price
    const compareAt = 'compare_at' in input ? input.compare_at : existing.compare_at
    if (compareAt != null && compareAt <= price) throw fail(400, 'Original price must be higher than the current price.')
    const images = input.images ?? existing.images
    if ((input.status ?? existing.status) === 'active' && images.length === 0 && (existing.status !== 'active' || input.images !== undefined)) {
      throw fail(400, 'Add at least one image before setting a product live.')
    }
    if (Object.keys(input).length === 0) return toProduct(existing)

    let rows
    try {
      rows = await productDbRequest('app_products', { method: 'PATCH', returning: true, query: { id: `eq.${id}` }, body: { ...input, updated_at: new Date().toISOString() } })
    } catch (error) { conflictToSlugError(error) }
    if (input.images) await removeImages(existing.images.filter((u) => !input.images.includes(u)))
    return toProduct(rows[0])
  }

  async function remove(id) {
    const existing = await getById(id)
    if (!existing) throw fail(404, 'Product not found.')
    await productDbRequest('app_products', { method: 'DELETE', query: { id: `eq.${id}` } })
    await removeImages(existing.images)
  }

  async function upload(req) {
    if (!storage) throw fail(503, 'Image storage is not configured. Set the R2_* variables in server/.env.')
    const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
    if (!UPLOAD_TYPES.includes(type)) throw fail(415, 'Upload a JPEG, PNG, WebP or AVIF image.')
    const raw = await readRaw(req, MAX_UPLOAD_BYTES)
    if (raw.length === 0) throw fail(400, 'The upload was empty.')
    let processed
    try {
      processed = await normaliseImage(raw)
    } catch (error) {
      if (error.status) throw error
      throw fail(400, 'That file could not be read as an image.')
    }
    return storage.put(`products/${randomUUID()}.webp`, processed, 'image/webp')
  }

  return async function handleProducts(req, res, url) {
    const { pathname } = url
    const publicCache = { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' }

    // ---- public ----
    if (req.method === 'GET' && pathname === '/api/products') {
      send(res, 200, await list(url, { adminView: false }), publicCache)
      return true
    }
    let match = req.method === 'GET' && pathname.match(/^\/api\/products\/([a-z0-9-]{1,80})$/)
    if (match) {
      const rows = await productDbRequest('app_products', { query: { select: '*', slug: `eq.${match[1]}`, status: 'eq.active', limit: '1' } })
      if (!rows?.[0]) send(res, 404, { error: 'Product not found.' })
      else send(res, 200, { product: toProduct(rows[0]) }, publicCache)
      return true
    }

    // ---- admin ----
    const isAdminRoute = pathname === '/api/admin/uploads' || pathname === '/api/admin/products' || pathname.startsWith('/api/admin/products/')
    if (!isAdminRoute) return false
    const idMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)$/)
    const known = (pathname === '/api/admin/uploads' && req.method === 'POST')
      || (pathname === '/api/admin/products' && ['GET', 'POST'].includes(req.method))
      || (idMatch && ['GET', 'PATCH', 'DELETE'].includes(req.method))
    if (!known) return false
    if (!await requireRole(req, res, 'admin')) return true // requireRole already replied

    if (pathname === '/api/admin/uploads') {
      send(res, 201, { url: await upload(req) })
      return true
    }
    if (pathname === '/api/admin/products') {
      if (req.method === 'GET') send(res, 200, await list(url, { adminView: true }))
      else send(res, 201, { product: await create(await readBody(req)) })
      return true
    }
    const id = idMatch[1]
    if (!UUID.test(id)) { send(res, 404, { error: 'Product not found.' }); return true }
    if (req.method === 'GET') {
      const row = await getById(id)
      if (!row) send(res, 404, { error: 'Product not found.' })
      else send(res, 200, { product: toProduct(row) })
    } else if (req.method === 'PATCH') {
      send(res, 200, { product: await update(id, await readBody(req)) })
    } else {
      await remove(id)
      send(res, 200, { ok: true })
    }
    return true
  }
}
