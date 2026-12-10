const fail = (status, message) => Object.assign(new Error(message), { status })

function parseItems(body) {
  if (!body || !Array.isArray(body.items) || body.items.length > 100) {
    throw fail(400, 'Cart items must be a list with no more than 100 entries.')
  }
  return body.items.map((item) => {
    if (!item || typeof item !== 'object'
      || typeof item.productId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(item.productId)
      || typeof item.size !== 'string' || item.size.trim().length < 1 || item.size.trim().length > 30
      || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 10
      || (item.color !== undefined && (typeof item.color !== 'string' || item.color.length > 30))) {
      throw fail(400, 'One or more cart items are invalid.')
    }
    return { productId: item.productId, size: item.size.trim(), ...(item.color ? { color: item.color.trim() } : {}), qty: item.qty }
  })
}

export function createCartRoutes({ dbRequest, send, readBody, requireRole }) {
  const cartDbRequest = async (...args) => {
    try { return await dbRequest(...args) }
    catch (error) {
      const message = String(error?.message ?? '')
      if (error?.code === 'PGRST205' || (message.includes('app_carts') && message.toLowerCase().includes('schema cache'))) {
        throw Object.assign(new Error('Customer cart storage is not set up yet. Apply the customer carts migration in Supabase, then try again.'), { status: 503 })
      }
      throw error
    }
  }

  return async function handleCart(req, res, url) {
    if (url.pathname !== '/api/cart' || !['GET', 'PUT'].includes(req.method)) return false
    const session = await requireRole(req, res, 'customer')
    if (!session) return true

    if (req.method === 'GET') {
      const rows = await cartDbRequest('app_carts', { query: { select: 'items', user_id: `eq.${session.user.id}`, limit: '1' } })
      send(res, 200, { items: rows?.[0]?.items ?? [] })
      return true
    }

    const items = parseItems(await readBody(req))
    const rows = await cartDbRequest('app_carts', {
      method: 'POST', query: { on_conflict: 'user_id' },
      body: { user_id: session.user.id, items, updated_at: new Date().toISOString() },
      prefer: 'resolution=merge-duplicates,return=representation',
    })
    send(res, 200, { items: rows?.[0]?.items ?? items })
    return true
  }
}
