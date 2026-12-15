import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
import { emailLayout, escapeEmailHtml } from './email.js'

const fail = (status, message) => Object.assign(new Error(message), { status })
const adminOrderStatuses = ['Shipped', 'Delivered', 'Cancelled']
const FREE_SHIPPING_THRESHOLD = 100000
const SHIPPING_FEE = 3000
const formatMoney = (amount) => `₦${Number(amount || 0).toLocaleString('en-NG')}`
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character])

function orderEmail(order, job) {
  const items = Array.isArray(order.items) ? order.items : []
  const address = order.shipping_address || {}
  const itemLines = items.map((item) => `${item.qty} × ${item.name} — ${item.size}${item.color ? `, ${item.color}` : ''} — ${formatMoney(item.price * item.qty)}`)
  const itemHtml = items.map((item) => `<tr><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(item.qty)} × ${escapeHtml(item.name)} <span style="color:#666">(${escapeHtml(item.size)}${item.color ? `, ${escapeHtml(item.color)}` : ''})</span></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${formatMoney(item.price * item.qty)}</td></tr>`).join('')
  const addressText = [address.address, address.city, address.region, address.country].filter(Boolean).join(', ')
  const detailsText = [
    `Order: ${order.order_number}`,
    `Customer: ${order.customer_name}`,
    `Email: ${order.email}`,
    `Phone: ${order.phone}`,
    `Delivery address: ${addressText}`,
    ...itemLines,
    `Subtotal: ${formatMoney(order.subtotal)}`,
    ...(order.cashback_redeemed ? [`Cashback used: -${formatMoney(order.cashback_redeemed)}`] : []),
    `Delivery: ${order.shipping ? formatMoney(order.shipping) : 'Free'}`,
    `Total paid: ${formatMoney(order.total)}`,
  ].join('\n')
  const heading = job.notification_type === 'shipped_customer'
    ? 'Your order has shipped'
    : job.notification_type === 'payment_admin' ? 'New paid order' : 'Payment confirmed'
  const intro = job.notification_type === 'shipped_customer'
    ? `Your order ${order.order_number} is on its way. We’ll deliver it to the address below.`
    : job.notification_type === 'payment_admin'
      ? `A customer payment has been confirmed for order ${order.order_number}.`
      : `We’ve received your payment for order ${order.order_number} and are preparing it.`
  const subject = job.notification_type === 'shipped_customer'
    ? `Your order has shipped — ${order.order_number}`
    : job.notification_type === 'payment_admin'
      ? `New paid order — ${order.order_number}`
      : `Payment confirmed — ${order.order_number}`
  const adminDetails = job.notification_type === 'payment_admin'
    ? `<p><strong>Customer:</strong> ${escapeHtml(order.customer_name)}<br><strong>Email:</strong> ${escapeHtml(order.email)}<br><strong>Phone:</strong> ${escapeHtml(order.phone)}</p><p><strong>Delivery address:</strong><br>${escapeHtml(addressText)}</p>`
    : ''
  const html = emailLayout({
    title: heading,
    preheader: intro,
    content: `<h1 style="margin:0 0 12px;font-size:24px;line-height:1.25">${escapeEmailHtml(heading)}</h1>
      <p style="margin:0 0 20px">${escapeEmailHtml(intro)}</p>
      ${adminDetails}
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin:20px 0">${itemHtml}</table>
      <p style="margin:0 0 6px">Subtotal: ${formatMoney(order.subtotal)}</p>
      ${order.cashback_redeemed ? `<p style="margin:0 0 6px">Cashback used: -${formatMoney(order.cashback_redeemed)}</p>` : ''}
      <p style="margin:0 0 16px">Delivery: ${order.shipping ? formatMoney(order.shipping) : 'Free'}</p>
      <p style="margin:0;padding-top:14px;border-top:1px solid #e7e5e4;font-size:18px"><strong>${job.notification_type === 'shipped_customer' ? 'Order total' : 'Total paid'}: ${formatMoney(order.total)}</strong></p>
      <p style="margin:20px 0 0"><strong>Delivery address</strong><br>${escapeEmailHtml(addressText)}</p>`,
  })
  const text = `${heading}\n\n${intro}\n\n${detailsText}\n\nBadoo Worldwide`
  return { to: job.recipient, subject, html, text }
}
  
function verifySignature(rawBody, headers, secret) {
  const v2 = headers['x-bachs-signature-v2']
  const timestampHeader = headers['x-bachs-timestamp']
  const legacy = headers['x-bachs-signature']
  let timestamp = timestampHeader
  let signatures = legacy ? [legacy] : []
  if (typeof v2 === 'string') {
    const parts = v2.split(',').map((part) => part.trim())
    timestamp = parts.find((part) => part.startsWith('t='))?.slice(2) || timestamp
    signatures = parts.filter((part) => part.startsWith('v1=')).map((part) => part.slice(3))
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest()
  return signatures.some((signature) => {
    if (!/^[a-f\d]{64}$/i.test(signature)) return false
    const supplied = Buffer.from(signature, 'hex')
    return supplied.length === expected.length && timingSafeEqual(expected, supplied)
  })
}

function mapOrder(row) {
  return {
    id: row.order_number,
    customerName: row.customer_name,
    email: row.email,
    phone: row.phone,
    items: row.items,
    subtotal: row.subtotal,
    shipping: row.shipping,
    total: row.total,
    cashbackUsed: row.cashback_redeemed || 0,
    status: row.status,
    paymentStatus: row.payment_status,
    inventoryIssue: row.inventory_issue === true,
    createdAt: row.created_at,
    city: row.city,
    address: row.shipping_address,
  }
}

export function createOrderRoutes({ dbRequest, send, sendEmail, readBody, readRawBody, requireRole, frontendUrl, bachsApiKey, bachsWebhookSecret }) {
  let emailWorkerRunning = false
  async function processOrderEmailQueue() {
    if (emailWorkerRunning || typeof sendEmail !== 'function') return
    emailWorkerRunning = true
    try {
      const jobs = await dbRequest('rpc/app_claim_order_email_notifications', { method: 'POST', body: { p_limit: 10 } })
      for (const job of jobs || []) {
        try {
          const rows = await dbRequest('app_orders', { query: { select: '*', id: `eq.${job.order_id}`, limit: '1' } })
          if (!rows?.[0]) throw new Error('The order for this email notification could not be found.')
          await sendEmail(orderEmail(rows[0], job))
          await dbRequest('app_order_email_outbox', {
            method: 'PATCH', query: { id: `eq.${job.id}` },
            body: { status: 'sent', sent_at: new Date().toISOString(), locked_at: null, last_error: null },
          })
        } catch (error) {
          const exhausted = job.attempts >= 8
          const delayMinutes = Math.min(360, 2 ** Math.max(1, job.attempts))
          await dbRequest('app_order_email_outbox', {
            method: 'PATCH', query: { id: `eq.${job.id}` },
            body: {
              status: exhausted ? 'failed' : 'pending',
              next_attempt_at: new Date(Date.now() + delayMinutes * 60 * 1000).toISOString(),
              locked_at: null,
              last_error: String(error?.message || 'Email delivery failed.').slice(0, 500),
            },
          }).catch((updateError) => console.error('Could not update order email queue:', updateError))
          if (exhausted) console.error(`Order email ${job.notification_type} failed after ${job.attempts} attempts for order ${job.order_id}.`)
        }
      }
    } catch (error) {
      console.error('Could not process order email queue:', error)
    } finally {
      emailWorkerRunning = false
    }
  }
  const emailWorkerTimer = setInterval(() => { void processOrderEmailQueue() }, 10_000)
  emailWorkerTimer.unref()

  async function releaseStaleReservations() {
    const cutoff = new Date(Date.now() - 90 * 60 * 1000).toISOString()
    const stale = await dbRequest('app_orders', { query: {
      select: 'order_number', stock_reserved: 'eq.true', payment_status: 'eq.pending', created_at: `lt.${cutoff}`, limit: '100',
    } })
    for (const order of stale || []) {
      await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: order.order_number, p_checkout_id: null } })
    }
  }

  async function checkout(req, res) {
    const session = await requireRole(req, res, 'customer')
    if (!session) return true
    const body = await readBody(req)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
    const address = typeof body.address === 'string' ? body.address.trim() : ''
    const city = typeof body.city === 'string' ? body.city.trim() : ''
    const region = typeof body.region === 'string' ? body.region.trim() : ''
    const country = typeof body.country === 'string' ? body.country.trim() : ''
    const paymentMethod = body.paymentMethod === 'transfer' ? 'transfer' : 'card'
    if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || phone.length < 7 || phone.length > 30 || address.length < 5 || address.length > 250
      || city.length < 2 || city.length > 100 || region.length < 2 || region.length > 100
      || country.length < 2 || country.length > 80) {
      throw fail(400, 'Please check your contact and delivery details and try again.')
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) throw fail(400, 'Your cart is empty or has too many items.')
    await releaseStaleReservations()

    const normalized = body.items.map((item) => {
      if (!item || typeof item.productId !== 'string' || !/^[a-f\d-]{36}$/i.test(item.productId)
        || typeof item.size !== 'string' || item.size.length > 30
        || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 10
        || !Number.isSafeInteger(item.displayedPrice) || item.displayedPrice < 0
        || (item.color !== undefined && (typeof item.color !== 'string' || item.color.length > 40))) {
        throw fail(400, 'One or more items in your cart are invalid. Please refresh your cart and try again.')
      }
      return { productId: item.productId, size: item.size.trim(), color: item.color?.trim() || '', qty: item.qty, displayedPrice: item.displayedPrice }
    })
    const ids = [...new Set(normalized.map((item) => item.productId))]
    const products = await dbRequest('app_products', { query: { select: 'id,name,slug,price,sizes,available_colors,stock,status,images', id: `in.(${ids.join(',')})` } })
    const byId = new Map((products || []).map((product) => [product.id, product]))
    const items = normalized.map((line) => {
      const product = byId.get(line.productId)
      if (!product || product.status !== 'active') throw fail(400, 'A product in your cart is no longer available. Please update your cart.')
      if (!Number.isSafeInteger(line.displayedPrice) || line.displayedPrice !== product.price) {
        throw fail(409, 'A product price changed since you opened checkout. Your cart has been refreshed; please review the updated total and try again.')
      }
      if (!product.sizes?.includes(line.size)) throw fail(400, `${product.name} is no longer available in size ${line.size}.`)
      if (line.color && product.available_colors?.length && !product.available_colors.includes(line.color)) throw fail(400, `The selected color for ${product.name} is no longer available.`)
      const quantityForProduct = normalized.filter((candidate) => candidate.productId === line.productId).reduce((sum, candidate) => sum + candidate.qty, 0)
      if (quantityForProduct > product.stock) throw fail(409, `There are only ${product.stock} ${product.name} available right now.`)
      return {
        productId: product.id, slug: product.slug, name: product.name, size: line.size,
        ...(line.color ? { color: line.color } : {}), qty: line.qty, price: product.price,
        image: product.images?.[0] || null,
      }
    })
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0)
    const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE
    const total = subtotal + shipping
    let referralPartnerId = null
    let referralCommissionPercent = 0
    const referredUsers = await dbRequest('app_users', { query: {
      select: 'referred_by', id: `eq.${session.user.id}`, limit: '1',
    } })
    const referredBy = referredUsers?.[0]?.referred_by
    if (referredBy) {
      const referralPartners = await dbRequest('app_users', { query: {
        select: 'id,referral_commission_percent', id: `eq.${referredBy}`, is_referral_partner: 'eq.true', limit: '1',
      } })
      if (referralPartners?.[0]) {
        referralPartnerId = referralPartners[0].id
        referralCommissionPercent = Number(referralPartners[0].referral_commission_percent) || 0
      }
    }
    const id = randomUUID()
    const orderNumber = `BDW-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
    const now = new Date().toISOString()
    const frontend = new URL(frontendUrl)
    if (['localhost', '127.0.0.1', '::1'].includes(frontend.hostname)) throw fail(503, 'Payments need a public store URL. Set FRONTEND_URL to your deployed site or a secure tunnel URL.')
    const rows = await dbRequest('app_orders', { method: 'POST', returning: true, body: {
      id, order_number: orderNumber, user_id: session.user.id, customer_name: name, email, phone, city,
      shipping_address: { address, city, region, country }, items, subtotal, shipping, total,
      cashback_redeemed: 0, referral_partner_id: referralPartnerId,
      referral_commission_percent: referralCommissionPercent,
      status: 'Pending', payment_status: 'pending', payment_provider: 'bachs',
      payment_reference: orderNumber, created_at: now, updated_at: now,
    } })

    const cashbackAmount = body.cashbackAmount ?? 0
    if (!Number.isSafeInteger(cashbackAmount) || cashbackAmount < 0) {
      throw fail(400, 'Enter a whole naira cashback amount of zero or more.')
    }
    if (cashbackAmount > 0) {
      const redeemed = await dbRequest('rpc/app_redeem_order_cashback', {
        method: 'POST', body: { p_order_number: orderNumber, p_user_id: session.user.id, p_requested_amount: cashbackAmount },
      })
      if (redeemed < 0) {
        await dbRequest('app_orders', { method: 'PATCH', query: { id: `eq.${id}` }, body: { status: 'Cancelled', payment_status: 'failed', updated_at: new Date().toISOString() } })
        throw fail(409, 'Your wallet changed. Refresh your wallet balance and try checkout again.')
      }
    }

    const reserved = await dbRequest('rpc/app_reserve_order_stock', { method: 'POST', body: { p_order_number: orderNumber } })
    if (reserved !== true) {
      await dbRequest('app_orders', { method: 'PATCH', query: { id: `eq.${id}` }, body: { status: 'Cancelled', payment_status: 'failed', updated_at: new Date().toISOString() } })
      throw fail(409, 'Stock changed while you were checking out. Please review your cart and try again.')
    }

    const latestOrder = await dbRequest('app_orders', { query: { select: 'total,cashback_redeemed', order_number: `eq.${orderNumber}`, limit: '1' } })
    const amountDue = latestOrder?.[0]?.total ?? total
    if (amountDue === 0) {
      const confirmed = await dbRequest('rpc/app_confirm_wallet_order', { method: 'POST', body: { p_order_number: orderNumber } })
      if (confirmed !== true) {
        await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: orderNumber, p_checkout_id: null } }).catch(() => {})
        throw fail(409, 'We could not complete the order with your wallet. Your cashback has been returned; please try again.')
      }
      const order = mapOrder({ ...rows?.[0], total: amountDue, cashback_redeemed: latestOrder?.[0]?.cashback_redeemed || 0, status: 'Paid', payment_status: 'paid' })
      send(res, 201, { order, checkoutUrl: null, paid: true })
      return true
    }
    if (!bachsApiKey) {
      await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: orderNumber, p_checkout_id: null } }).catch(() => {})
      throw fail(503, 'Online payment is not configured yet. Please contact the store.')
    }

    let checkoutResponse
    try {
      const apiBase = process.env.BACHS_API_BASE_URL || (bachsApiKey.startsWith('sk_sandbox_') ? 'https://sandbox-api.bachs.io' : 'https://api.bachs.io')
      checkoutResponse = await fetch(`${apiBase.replace(/\/$/, '')}/v1/checkout-sessions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${bachsApiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `order-${id}` },
        body: JSON.stringify({
          pricing: { currency: 'NGN', amount: String(amountDue) },
          customer: { email, name, phone_number: phone },
          payment_method_types: [paymentMethod === 'transfer' ? 'NGN_BANK_TRANSFER' : 'NGN_CARD'],
          reference: orderNumber,
          metadata: { order_id: id, order_number: orderNumber },
          expires_in_minutes: 60,
          success_url: `${frontendUrl}/order-confirmed/${encodeURIComponent(orderNumber)}`,
          cancel_url: `${frontendUrl}/checkout?payment=cancelled`,
        }),
      })
    } catch {
      await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: orderNumber, p_checkout_id: null } }).catch(() => {})
      throw fail(502, 'We could not connect to the payment service. Your order was not charged. Please try again.')
    }
    const payment = await checkoutResponse.json().catch(() => ({}))
    if (!checkoutResponse.ok || typeof payment.checkout_url !== 'string' || typeof payment.checkout_id !== 'string') {
      console.error('Bachs checkout creation failed:', checkoutResponse.status, payment?.message || payment?.error || 'Unknown payment error')
      await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: orderNumber, p_checkout_id: null } }).catch(() => {})
      throw fail(502, 'We could not start your payment. Please check your details and try again.')
    }
    try {
      await dbRequest('app_orders', { method: 'PATCH', query: { id: `eq.${id}` }, body: { checkout_id: payment.checkout_id, updated_at: new Date().toISOString() } })
    } catch (error) {
      await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: orderNumber, p_checkout_id: null } }).catch(() => {})
      throw error
    }
    send(res, 201, { order: mapOrder({ ...rows?.[0], total: amountDue, cashback_redeemed: latestOrder?.[0]?.cashback_redeemed || 0 }), checkoutUrl: payment.checkout_url })
    return true
  }

  async function webhook(req, res) {
    if (!bachsWebhookSecret) throw fail(503, 'Payment notifications are not configured.')
    const rawBody = await readRawBody(req, 1024 * 1024)
    if (!verifySignature(rawBody, req.headers, bachsWebhookSecret)) throw fail(400, 'Invalid payment notification signature.')
    let event
    try { event = JSON.parse(rawBody.toString('utf8')) } catch { throw fail(400, 'Invalid payment notification.') }
    if (event.type === 'collection.succeeded') {
      const checkoutId = event.data?.checkout_id
      const orderNumber = event.data?.metadata?.order_number || event.data?.reference || event.metadata?.order_number
      const rows = checkoutId
        ? await dbRequest('app_orders', { query: { select: 'order_number,total,payment_status,checkout_id', checkout_id: `eq.${checkoutId}`, limit: '1' } })
        : []
      const order = rows?.[0] || (orderNumber ? (await dbRequest('app_orders', { query: { select: 'order_number,total,payment_status,checkout_id', order_number: `eq.${orderNumber}`, limit: '1' } }))?.[0] : null)
      if (order) {
        const amount = Number(event.data?.amount)
        const currency = String(event.data?.currency || '').toUpperCase()
        if (!Number.isSafeInteger(amount) || amount !== order.total || currency !== 'NGN') {
          console.error(`Bachs payment amount/currency mismatch for order ${order.order_number}.`)
          throw fail(400, 'Payment details did not match the order.')
        }
        const confirmed = await dbRequest('rpc/app_confirm_bachs_order', { method: 'POST', body: {
          p_order_number: order.order_number, p_checkout_id: checkoutId || order.checkout_id, p_amount: amount, p_currency: currency,
        } })
        if (confirmed !== true) throw fail(400, 'Payment could not be matched to the order.')
      }
    } else if (event.type === 'checkout.expired') {
      const checkoutId = event.data?.checkout_id || event.data?.id
      if (checkoutId) {
        const rows = await dbRequest('app_orders', { query: { select: 'order_number', checkout_id: `eq.${checkoutId}`, limit: '1' } })
        if (rows?.[0]) await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: rows[0].order_number, p_checkout_id: checkoutId } })
      }
    }
    if (event.id) await dbRequest('app_bachs_webhook_events', { method: 'POST', query: { on_conflict: 'event_id' }, body: { event_id: event.id, event_type: event.type }, prefer: 'resolution=ignore-duplicates,return=minimal' })
    send(res, 200, { received: true })
    return true
  }

  return async function handleOrders(req, res, url) {
    if (req.method === 'POST' && url.pathname === '/api/webhooks/bachs') return webhook(req, res)
    if (req.method === 'POST' && url.pathname === '/api/orders/checkout') return checkout(req, res)
    if (req.method === 'GET' && url.pathname === '/api/orders') {
      const session = await requireRole(req, res, 'customer')
      if (!session) return true
      const rows = await dbRequest('app_orders', { query: { select: '*', user_id: `eq.${session.user.id}`, order: 'created_at.desc', limit: '100' } })
      send(res, 200, { orders: (rows || []).map(mapOrder) })
      return true
    }
    const orderMatch = url.pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/)
    if (req.method === 'GET' && orderMatch) {
      const session = await requireRole(req, res, 'customer')
      if (!session) return true
      const rows = await dbRequest('app_orders', { query: { select: '*', order_number: `eq.${orderMatch[1]}`, user_id: `eq.${session.user.id}`, limit: '1' } })
      if (!rows?.[0]) throw fail(404, 'We could not find that order in your account.')
      send(res, 200, { order: mapOrder(rows[0]) })
      return true
    }
    if (req.method === 'GET' && url.pathname === '/api/admin/orders') {
      if (!await requireRole(req, res, 'admin')) return true
      const rows = await dbRequest('app_orders', { query: { select: '*', order: 'created_at.desc', limit: '500' } })
      send(res, 200, { orders: (rows || []).map(mapOrder) })
      return true
    }
    const verifyPaymentMatch = url.pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)\/verify-payment$/)
    if (req.method === 'POST' && verifyPaymentMatch) {
      if (!await requireRole(req, res, 'admin')) return true
      send(res, 501, { error: 'Payment verification is not implemented.' })
      return true
    }
    const refundMatch = url.pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)\/refund$/)
    if (req.method === 'POST' && refundMatch) {
      if (!await requireRole(req, res, 'admin')) return true
      const body = await readBody(req)
      const refundReference = typeof body.refundReference === 'string' ? body.refundReference.trim() : ''
      if (!refundReference || refundReference.length > 120) throw fail(400, 'Enter the payment provider refund reference after issuing the refund.')
      const rows = await dbRequest('app_orders', {
        method: 'PATCH', returning: true,
        query: { order_number: `eq.${refundMatch[1]}`, payment_status: 'eq.paid', select: '*' },
        body: { status: 'Cancelled', payment_status: 'refunded', refund_reference: refundReference, updated_at: new Date().toISOString() },
      })
      if (!rows?.[0]) throw fail(409, 'Only paid orders can be recorded as refunded. Refresh orders and check the payment status.')
      send(res, 200, { order: mapOrder(rows[0]) })
      return true
    }
    const adminMatch = url.pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)$/)
    if (req.method === 'PATCH' && adminMatch) {
      if (!await requireRole(req, res, 'admin')) return true
      const body = await readBody(req)
      if (!adminOrderStatuses.includes(body.status)) throw fail(400, 'Payment status is updated automatically. Choose a shipping or cancellation status instead.')
      const current = await dbRequest('app_orders', { query: { select: 'status,payment_status,order_number', order_number: `eq.${adminMatch[1]}`, limit: '1' } })
      if (!current?.[0]) throw fail(404, 'We could not find that order.')
      if (['Shipped', 'Delivered'].includes(body.status) && current[0].payment_status !== 'paid') throw fail(409, 'This order must be paid before it can be shipped or delivered.')
      const allowedNextStatuses = {
        Pending: ['Cancelled'], Paid: ['Shipped', 'Cancelled'],
        Shipped: ['Delivered', 'Cancelled'], Delivered: [], Cancelled: [],
      }
      if (!allowedNextStatuses[current[0].status]?.includes(body.status)) throw fail(409, 'This order cannot be moved to that status.')
      if (body.status === 'Cancelled' && current[0].payment_status !== 'paid') {
        await dbRequest('rpc/app_release_order_stock', { method: 'POST', body: { p_order_number: current[0].order_number, p_checkout_id: null } })
        const cancelled = await dbRequest('app_orders', { query: { select: '*', order_number: `eq.${adminMatch[1]}`, limit: '1' } })
        if (!cancelled?.[0]) throw fail(404, 'We could not find that order.')
        send(res, 200, { order: mapOrder(cancelled[0]) })
        return true
      }
      const rows = await dbRequest('app_orders', { method: 'PATCH', returning: true, query: { order_number: `eq.${adminMatch[1]}`, select: '*' }, body: { status: body.status, updated_at: new Date().toISOString() } })
      if (!rows?.[0]) throw fail(404, 'We could not find that order.')
      send(res, 200, { order: mapOrder(rows[0]) })
      return true
    }
    return false
  }
}
