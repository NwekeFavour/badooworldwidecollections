import 'dotenv/config'
import { createServer } from 'node:http'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { createCartRoutes } from './cart.js'
import { createOrderRoutes } from './orders.js'
import { createProductRoutes } from './products.js'
import { createR2Storage } from './storage.js'

const port = Number(process.env.PORT || 4000)
const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173'
const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '')
const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
const sendlibertyApiKey = process.env.SENDLIBERTY_API_KEY
const sendlibertyFrom = process.env.SENDLIBERTY_FROM
const frontendUrl = (process.env.FRONTEND_URL || frontendOrigin).replace(/\/$/, '')
const allowedFrontendOrigins = new Set([frontendOrigin, frontendUrl].map((value) => new URL(value).origin))
const bachsApiKey = process.env.BACHS_API_KEY
const bachsWebhookSecret = process.env.BACHS_WEBHOOK_SECRET
const sessionDuration = 30 * 24 * 60 * 60 * 1000
const secureCookies = process.env.NODE_ENV === 'production' || new URL(frontendUrl).protocol === 'https:'
const loginFailures = new Map()
const emailSendAttempts = new Map()

if (!supabaseUrl || !supabaseKey) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in server/.env.')

const asUser = (row) => row && ({ id: row.id, name: row.name, email: row.email, role: row.role, createdAt: row.created_at })
const hashToken = (token) => createHash('sha256').update(token).digest('hex')
const cookieOptions = `Path=/api; HttpOnly; SameSite=${secureCookies ? 'None' : 'Lax'}${secureCookies ? '; Secure' : ''}`

async function dbRequest(table, { method = 'GET', query = {}, body, returning = false, prefer } = {}) {
  const url = new URL(`/rest/v1/${table}`, supabaseUrl)
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
  const headers = { apikey: supabaseKey, 'Content-Type': 'application/json' }
  // New Supabase secret keys belong in apikey. Legacy service_role keys are JWTs and
  // also need Authorization for PostgREST to select the service_role database role.
  if (supabaseKey.startsWith('eyJ')) headers.Authorization = `Bearer ${supabaseKey}`
  if (prefer) headers.Prefer = prefer
  else if (returning) headers.Prefer = 'return=representation'
  const response = await fetch(url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const result = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {  
    const error = new Error(result?.message || result?.msg || `Supabase returned HTTP ${response.status}.`)
    error.code = result?.code
    error.status = response.status
    throw error
  }
  return result
}

async function findUserByEmail(email) {
  const rows = await dbRequest('app_users', { query: { select: '*', email: `eq.${email}`, limit: '1' } })
  return rows?.[0] || null
}

async function sendEmail({ to, subject, html, text }) {
  if (!sendlibertyApiKey) throw Object.assign(new Error('Email delivery is not configured. Set SENDLIBERTY_API_KEY.'), { status: 503 })
  const emailOrigin = new URL(frontendOrigin).origin
  const response = await fetch('https://sendliberty.com/api/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${sendlibertyApiKey}`, 'Content-Type': 'application/json', Origin: emailOrigin },
    body: JSON.stringify({ ...(sendlibertyFrom ? { from: sendlibertyFrom } : {}), to, subject, html, text }),
  })
  if (!response.ok) {
    const details = await response.text()
    console.error(`Sendliberty email request failed (${response.status}): ${details}`)
    throw Object.assign(new Error('We could not send the email right now. Please try again.'), { status: 503 })
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
}

function emailSendLimitReached(client) {
  const now = Date.now()
  const recent = (emailSendAttempts.get(client) || []).filter((time) => time > now - 60 * 60 * 1000)
  if (recent.length >= 5) return true
  recent.push(now)
  emailSendAttempts.set(client, recent)
  return false
}

async function createEmailToken(user, purpose) {
  await dbRequest('app_email_tokens', { method: 'DELETE', query: { user_id: `eq.${user.id}`, purpose: `eq.${purpose}` } })
  const token = randomBytes(32).toString('hex')
  const expiresAt = Date.now() + (purpose === 'verify_email' ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000)
  const tokenHash = hashToken(token)
  await dbRequest('app_email_tokens', { method: 'POST', body: {
    token_hash: tokenHash, user_id: user.id, purpose,
    expires_at: new Date(expiresAt).toISOString(), created_at: new Date().toISOString(),
  } })

  const isVerification = purpose === 'verify_email'
  const link = `${frontendUrl}/${isVerification ? 'verify-email' : 'reset-password'}?token=${encodeURIComponent(token)}`
  const name = escapeHtml(user.name)
  const action = isVerification ? 'Verify email address' : 'Reset password'
  const subject = isVerification ? 'Verify your Badoo Worldwide account' : 'Reset your Badoo Worldwide password'
  const intro = isVerification
    ? 'Confirm your email address to finish creating your account.'
    : 'We received a request to reset your password. This link expires in one hour.'
  const plainIntro = isVerification
    ? 'You received this because an account was created with this email address.'
    : 'You received this because a password reset was requested for your account.'
  await sendEmail({
    to: user.email,
    subject,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#171717"><p>Hi ${name},</p><p>${intro}</p><p><a href="${link}">${action}</a></p><p>${plainIntro} If you did not request this, you can ignore this email.</p><p>Badoo Worldwide</p></div>`,
    text: `Hi ${user.name},\n\n${intro}\n\n${link}\n\n${plainIntro} If you did not request this, you can ignore this email.\n\nBadoo Worldwide`,
  })
  return tokenHash
}

async function getSession(req, res) {
  const token = readCookie(req, 'badoo_session')
  if (!token) return null
  const rows = await dbRequest('app_sessions', {
    query: { select: 'token_hash,user_id,expires_at,app_users(*)', token_hash: `eq.${hashToken(token)}`, expires_at: `gt.${new Date().toISOString()}`, limit: '1' },
  })
  const row = rows?.[0]
  const user = row?.app_users
  if (!user) {
    clearSessionCookie(res)
    return null
  }
  return { user: asUser(user), tokenHash: row.token_hash, expiresAt: row.expires_at }
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })
  res.end(JSON.stringify(body))
}

function setSessionCookie(res, token, maxAge) {
  res.setHeader('Set-Cookie', `badoo_session=${token}; ${cookieOptions}${maxAge ? `; Max-Age=${Math.floor(maxAge / 1000)}` : ''}`)
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `badoo_session=; ${cookieOptions}; Max-Age=0`)
}
  
function readCookie(req, name) {
  const entry = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null
}

async function readBody(req) {
  const raw = await readRawBody(req, 16_384)
  try { return JSON.parse(raw.toString('utf8') || '{}') } catch { throw Object.assign(new Error('Invalid JSON body.'), { status: 400 }) }
}

async function readRawBody(req, limit) {
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > limit) throw Object.assign(new Error('Request body is too large.'), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function requireRole(req, res, role) {
  const session = await getSession(req, res)
  if (!session) { send(res, 401, { error: 'Please sign in to continue.' }); return null }
  if (session.user.role !== role) { send(res, 403, { error: 'You do not have permission to do that.' }); return null }
  return session
}

async function createSession(user, remember, res) {
  const token = randomBytes(32).toString('hex')
  const now = Date.now()
  const maxAge = remember ? sessionDuration : 8 * 60 * 60 * 1000
  const expiresAt = new Date(now + maxAge).toISOString()
  await dbRequest('app_sessions', { method: 'POST', body: {
    token_hash: hashToken(token), user_id: user.id,
    expires_at: expiresAt, created_at: new Date(now).toISOString(),
  } })
  setSessionCookie(res, token, remember ? maxAge : null)
  send(res, 200, { user: asUser(user), expiresAt })
}

async function provisionAdmin() {
  const now = new Date().toISOString()
  await dbRequest('app_sessions', { method: 'DELETE', query: { expires_at: `lt.${now}` } })
  await dbRequest('app_email_tokens', { method: 'DELETE', query: { expires_at: `lt.${now}` } })
  const rows = await dbRequest('app_users', { query: { select: 'id', role: 'eq.admin', limit: '1' } })
  if (rows?.length) return
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD to provision the first admin.')
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) throw new Error('ADMIN_PASSWORD must be at least 12 characters and no more than 72 bytes.')
  const name = process.env.ADMIN_NAME?.trim() || 'Badoo Admin'
  await dbRequest('app_users', { method: 'POST', body: {
    id: randomUUID(), name, email, password_hash: await bcrypt.hash(password, 12), role: 'admin',
  } })
  console.info(`Provisioned initial admin account for ${email}`)
}   
    
try {
  await provisionAdmin()
} catch (error) {
  console.error('Supabase auth setup failed. Apply every SQL migration in filename order and confirm the server key has access to the auth tables.')
  console.error(error)
  process.exit(1)
}

const storage = createR2Storage()
const handleProducts = createProductRoutes({ dbRequest, send, readBody, requireRole, storage })
const handleCart = createCartRoutes({ dbRequest, send, readBody, requireRole })
const handleOrders = createOrderRoutes({ dbRequest, send, sendEmail: sendlibertyApiKey ? sendEmail : null, readBody, readRawBody, requireRole, frontendUrl, bachsApiKey, bachsWebhookSecret })
  
const server = createServer(async (req, res) => {
  const origin = req.headers.origin
  if (origin && !allowedFrontendOrigins.has(origin)) return send(res, 403, { error: 'Origin not allowed.' })
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' })
    return res.end()
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  try {
    if (await handleOrders(req, res, url)) return
    if (await handleProducts(req, res, url)) return
    if (await handleCart(req, res, url)) return
    if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, { ok: true })

    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const body = await readBody(req)
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (name.length < 2 || name.length > 100) return send(res, 400, { error: 'Enter a name between 2 and 100 characters.' })
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return send(res, 400, { error: 'Enter a valid email address.' })
      if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return send(res, 400, { error: 'Password must be at least 8 characters and no more than 72 bytes.' })
      if (emailSendLimitReached(req.socket.remoteAddress || 'unknown')) return send(res, 429, { error: 'Too many email requests. Try again in an hour.' }, { 'Retry-After': '3600' })
      if (await findUserByEmail(email)) return send(res, 409, { error: 'An account with this email already exists.' })
      const user = { id: randomUUID(), name, email, role: 'customer', email_verified: false, created_at: new Date().toISOString(), password_hash: await bcrypt.hash(password, 12) }
      await dbRequest('app_users', { method: 'POST', body: user })
      try {
        await createEmailToken(user, 'verify_email')
      } catch (error) {
        await dbRequest('app_users', { method: 'DELETE', query: { id: `eq.${user.id}` } }).catch(() => {})
        throw error
      }
      return send(res, 202, { message: 'Check your inbox for a verification link to finish creating your account.' })
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/verify-email') {
      const body = await readBody(req)
      const token = typeof body.token === 'string' ? body.token : ''
      const tokenHash = hashToken(token)
      const tokens = await dbRequest('app_email_tokens', { query: {
        select: 'token_hash,user_id,expires_at,used_at', token_hash: `eq.${tokenHash}`,
        purpose: 'eq.verify_email', expires_at: `gt.${new Date().toISOString()}`, limit: '1',
      } })
      const verification = tokens?.[0]
      if (!verification) {
        const existingSession = await getSession(req, res)
        if (existingSession?.user.role === 'customer') return send(res, 200, { user: existingSession.user, expiresAt: existingSession.expiresAt, message: 'Your email is already verified. You are signed in.' })
        return send(res, 400, { error: 'This verification link is invalid or has expired. Sign in if you have already verified your email.' })
      }
      if (verification.used_at) return send(res, 200, { alreadyVerified: true, message: 'This email has already been verified. Please sign in.' })
      const users = await dbRequest('app_users', { query: { select: '*', id: `eq.${verification.user_id}`, limit: '1' } })
      const user = users?.[0]
      if (!user) return send(res, 400, { error: 'This verification link is invalid or has expired.' })
      await dbRequest('app_users', { method: 'PATCH', query: { id: `eq.${user.id}` }, body: { email_verified: true } })
      await dbRequest('app_email_tokens', { method: 'PATCH', query: { token_hash: `eq.${verification.token_hash}` }, body: { used_at: new Date().toISOString() } })
      return await createSession({ ...user, email_verified: true }, true, res)
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/resend-verification') {
      const body = await readBody(req)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      if (emailSendLimitReached(req.socket.remoteAddress || 'unknown')) return send(res, 429, { error: 'Too many email requests. Try again in an hour.' }, { 'Retry-After': '3600' })
      const user = email ? await findUserByEmail(email) : null
      if (user && !user.email_verified && user.role === 'customer') {
        try { await createEmailToken(user, 'verify_email') }
        catch (error) { console.error('Could not resend verification email:', error) }
      }
      return send(res, 200, { message: 'If that account needs verification, a new link has been sent.' })
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await readBody(req)
      const client = req.socket.remoteAddress || 'unknown'
      const now = Date.now()
      const recent = (loginFailures.get(client) || []).filter((time) => time > now - 15 * 60 * 1000)
      if (recent.length >= 10) return send(res, 429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' }, { 'Retry-After': '900' })
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      const role = body.role === 'admin' ? 'admin' : 'customer'
      const user = await findUserByEmail(email)
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        recent.push(now)
        loginFailures.set(client, recent)
        return send(res, 401, { error: 'Incorrect email or password.' })
      }
      loginFailures.delete(client)
      if (!user.email_verified) return send(res, 403, { error: 'Please verify your email address using the link we sent before signing in.' })
      if (user.role !== role) return send(res, 403, { error: role === 'admin' ? 'This account does not have admin access.' : 'This is an admin account. Please use the admin sign-in page.' })
      return await createSession(user, body.remember !== false, res)
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/forgot-password') {
      const body = await readBody(req)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      if (emailSendLimitReached(req.socket.remoteAddress || 'unknown')) return send(res, 429, { error: 'Too many email requests. Try again in an hour.' }, { 'Retry-After': '3600' })
      const user = email ? await findUserByEmail(email) : null
      if (user?.email_verified) {
        try { await createEmailToken(user, 'reset_password') }
        catch (error) { console.error('Could not send password reset email:', error) }
      }
      return send(res, 200, { message: 'If an account exists for that email, a password reset link is on its way.' })
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/reset-password') {
      const body = await readBody(req)
      const token = typeof body.token === 'string' ? body.token : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return send(res, 400, { error: 'Password must be at least 8 characters and no more than 72 bytes.' })
      const tokens = await dbRequest('app_email_tokens', { query: {
        select: 'token_hash,user_id', token_hash: `eq.${hashToken(token)}`,
        purpose: 'eq.reset_password', expires_at: `gt.${new Date().toISOString()}`, limit: '1',
      } })
      const reset = tokens?.[0]
      if (!reset) return send(res, 400, { error: 'This reset link is invalid or has expired.' })
      await dbRequest('app_users', { method: 'PATCH', query: { id: `eq.${reset.user_id}` }, body: { password_hash: await bcrypt.hash(password, 12) } })
      await dbRequest('app_email_tokens', { method: 'DELETE', query: { user_id: `eq.${reset.user_id}` } })
      await dbRequest('app_sessions', { method: 'DELETE', query: { user_id: `eq.${reset.user_id}` } })
      clearSessionCookie(res)
      return send(res, 200, { ok: true })
    }

    if (req.method === 'GET' && url.pathname === '/api/auth/me') {
      const session = await getSession(req, res)
      return session ? send(res, 200, { user: session.user, expiresAt: session.expiresAt }) : send(res, 401, { error: 'Not signed in.' })
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
      const session = await getSession(req, res)
      if (session) await dbRequest('app_sessions', { method: 'DELETE', query: { token_hash: `eq.${session.tokenHash}` } })
      clearSessionCookie(res)
      return send(res, 200, { ok: true })
    }

    if (req.method === 'PATCH' && url.pathname === '/api/auth/profile') {
      const session = await requireRole(req, res, 'customer')
      if (!session) return
      const body = await readBody(req)
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (name.length < 2 || name.length > 100) return send(res, 400, { error: 'Enter a name between 2 and 100 characters.' })
      const rows = await dbRequest('app_users', { method: 'PATCH', query: { id: `eq.${session.user.id}`, select: '*' }, body: { name }, returning: true })
      return send(res, 200, { user: asUser(rows?.[0]) })
    }

    if (req.method === 'GET' && url.pathname === '/api/admin/customers') {
      if (!await requireRole(req, res, 'admin')) return
      const customers = await dbRequest('app_users', { query: { select: 'id,name,email,created_at', role: 'eq.customer', order: 'created_at.desc' } })
      return send(res, 200, { customers: (customers || []).map(asUser) })
    }

    return send(res, 404, { error: 'Route not found.' })
  } catch (error) {
    if (error.status) return send(res, error.status, { error: error.message })
    if (error.code === '23505') return send(res, 409, { error: 'An account with this email already exists.' })
    console.error(error)
    return send(res, 500, { error: 'Something went wrong. Please try again.' })
  }
})

server.listen(port, () => console.info(`Auth API listening on http://localhost:${port}`))

function shutdown() {
  server.close(() => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
