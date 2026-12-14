const fail = (status, message) => Object.assign(new Error(message), { status })
const validUuid = (value) => typeof value === 'string' && /^[a-f\d-]{36}$/i.test(value)
const userMap = (row) => ({ id: row.id, name: row.name, email: row.email, createdAt: row.created_at })

function referralSlug(name) {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'referral'
}

export function createReferralRoutes({ dbRequest, send, sendEmail, readBody, requireRole, frontendUrl }) {
  async function allRows(table, query, pageSize = 1000) {
    const result = []
    let offset = 0
    while (true) {
      const stableOrder = query.order ? `${query.order},id.asc` : 'id.asc'
      const page = await dbRequest(table, { query: { ...query, order: stableOrder, limit: String(pageSize), offset: String(offset) } }) || []
      result.push(...page)
      if (page.length < pageSize) return result
      offset += page.length
    }
  }

  async function wallet(req, res) {
    const session = await requireRole(req, res, 'customer')
    if (!session) return true
    const [balance, rows] = await Promise.all([
      dbRequest('rpc/app_wallet_balance', { method: 'POST', body: { p_user_id: session.user.id } }),
      dbRequest('app_wallet_transactions', { query: {
        select: 'id,transaction_type,amount,description,created_at', user_id: `eq.${session.user.id}`,
        order: 'created_at.desc', limit: '200',
      } }),
    ])
    const transactions = rows || []
    return send(res, 200, {
      balance: Number(balance) || 0,
      transactions: transactions.map((row) => ({
        id: row.id, type: row.transaction_type, amount: row.amount,
        description: row.description, createdAt: row.created_at,
      })),
    })
  }

  async function customerReferrals(req, res) {
    const session = await requireRole(req, res, 'customer')
    if (!session) return true
    const partners = await dbRequest('app_users', { query: {
      select: 'id,name,email,is_referral_partner,referral_code,referral_commission_percent,referral_signup_cashback',
      id: `eq.${session.user.id}`, is_referral_partner: 'eq.true', limit: '1',
    } })
    const partner = partners?.[0]
    if (!partner) return send(res, 403, { error: 'Referral partner details are not available for this account.' })

    const [customerRows, commissionRows, orderRows] = await Promise.all([
      allRows('app_users', {
        select: 'id,name,created_at', referred_by: `eq.${partner.id}`, order: 'created_at.desc', limit: '500',
      }),
      allRows('app_referral_commissions', {
        select: 'id,order_id,referred_user_id,commission_percent,commission_base,commission_amount,status,created_at,settled_at',
        referral_partner_id: `eq.${partner.id}`, order: 'created_at.desc', limit: '1000',
      }),
      allRows('app_orders', {
        select: 'id,order_number,user_id,subtotal,total,cashback_redeemed,status,payment_status,referral_commission_percent,created_at',
        referral_partner_id: `eq.${partner.id}`, order: 'created_at.desc', limit: '1000',
      }),
    ])
    const commissionsByOrder = new Map((commissionRows || []).map((row) => [row.order_id, row]))
    return send(res, 200, {
      partner: {
        referralCode: partner.referral_code,
        referralLink: `${frontendUrl}/${partner.referral_code}/register`,
        commissionPercent: Number(partner.referral_commission_percent),
        signupCashback: partner.referral_signup_cashback,
      },
      referredCustomers: (customerRows || []).map(userMap),
      orders: (orderRows || []).map((row) => {
        const commission = commissionsByOrder.get(row.id)
        const commissionBase = Math.max(row.subtotal - row.cashback_redeemed, 0)
        const commissionPercent = Number(row.referral_commission_percent)
        return {
          id: row.id, orderNumber: row.order_number, paymentStatus: row.payment_status,
          orderStatus: row.status, commissionPercent, commissionBase,
          commissionAmount: commission?.commission_amount ?? (['pending', 'paid'].includes(row.payment_status) ? Math.round(commissionBase * commissionPercent / 100) : 0),
          commissionStatus: commission?.status ?? (row.payment_status === 'pending' ? 'awaiting_payment' : 'not_earned'),
          createdAt: row.created_at,
        }
      }),
    })
  }

  async function publicReferral(req, res, code) {
    const normalized = String(code || '').toLowerCase()
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) return send(res, 404, { error: 'This referral link could not be found.' })
    const partners = await dbRequest('app_users', { query: {
      select: 'id,name,referral_signup_cashback', referral_code: `eq.${normalized}`,
      is_referral_partner: 'eq.true', role: 'eq.customer', limit: '1',
    } })
    const partner = partners?.[0]
    if (!partner) return send(res, 404, { error: 'This referral link is no longer active.' })
    return send(res, 200, { referrerName: partner.name, signupCashback: partner.referral_signup_cashback })
  }

  async function adminReferrals(req, res) {
    const session = await requireRole(req, res, 'admin')
    if (!session) return true
    const [partners, commissionRows, orderRows, adjustmentRows, settlementRows] = await Promise.all([
      allRows('app_users', {
        select: 'id,name,email,referral_code,referral_commission_percent,referral_signup_cashback,created_at',
        is_referral_partner: 'eq.true', order: 'created_at.desc', limit: '500',
      }),
      allRows('app_referral_commissions', {
        select: 'id,order_id,referral_partner_id,referred_user_id,commission_percent,commission_base,commission_amount,status,created_at,settled_at,settlement_cash_amount,settlement_offset_amount',
        order: 'created_at.desc', limit: '1000',
      }),
      allRows('app_orders', {
        select: 'id,order_number,user_id,referral_partner_id,subtotal,total,cashback_redeemed,status,payment_status,referral_commission_percent,created_at',
        referral_partner_id: 'not.is.null', order: 'created_at.desc', limit: '1000',
      }),
      allRows('app_referral_adjustments', { select: 'id,referral_partner_id,refunded_order_id,amount,applied_amount,status,created_at', order: 'created_at.desc' }),
      allRows('app_referral_settlements', { select: 'id,referral_partner_id,settled_by,commission_ids,gross_amount,offset_amount,amount_paid,payout_reference,created_at', order: 'created_at.desc' }),
    ])
    const commissions = commissionRows || []
    const userIds = [...new Set([
      ...(orderRows || []).flatMap((row) => [row.referral_partner_id, row.user_id]),
      ...(settlementRows || []).flatMap((row) => [row.referral_partner_id, row.settled_by]),
    ])]
    const users = []
    for (let index = 0; index < userIds.length; index += 100) {
      const batch = userIds.slice(index, index + 100)
      users.push(...(await dbRequest('app_users', { query: { select: 'id,name,email', id: `in.(${batch.join(',')})` } }) || []))
    }
    const usersById = new Map((users || []).map((row) => [row.id, row]))
    const commissionsByOrder = new Map(commissions.map((row) => [row.order_id, row]))
    return send(res, 200, {
      partners: (partners || []).map((row) => ({
        ...userMap(row), referralCode: row.referral_code,
        commissionPercent: Number(row.referral_commission_percent), signupCashback: row.referral_signup_cashback,
      })),
      adjustments: (adjustmentRows || []).map((row) => ({
        id: row.id, partnerId: row.referral_partner_id, orderId: row.refunded_order_id,
        amount: row.amount, appliedAmount: row.applied_amount, status: row.status, createdAt: row.created_at,
      })),
      settlements: (settlementRows || []).map((row) => ({
        id: row.id, partnerId: row.referral_partner_id,
        partner: usersById.get(row.referral_partner_id)?.name || 'Referral partner',
        admin: usersById.get(row.settled_by)?.name || 'Admin', commissionIds: row.commission_ids,
        grossAmount: row.gross_amount, offsetAmount: row.offset_amount, amountPaid: row.amount_paid,
        payoutReference: row.payout_reference, createdAt: row.created_at,
      })),
      commissions: (orderRows || []).map((row) => {
        const commission = commissionsByOrder.get(row.id)
        const commissionBase = Math.max(row.subtotal - row.cashback_redeemed, 0)
        const commissionPercent = Number(row.referral_commission_percent)
        return {
          id: commission?.id || row.id, orderNumber: row.order_number,
          partnerId: row.referral_partner_id, referredCustomerId: row.user_id,
          orderTotal: row.total, paymentStatus: row.payment_status, orderStatus: row.status,
          partner: usersById.get(row.referral_partner_id)?.name || 'Referral partner',
          referredCustomer: usersById.get(row.user_id)?.name || 'Customer',
          commissionPercent, commissionBase,
          commissionAmount: commission?.commission_amount ?? (['pending', 'paid'].includes(row.payment_status) ? Math.round(commissionBase * commissionPercent / 100) : 0),
          status: commission?.status ?? (row.payment_status === 'pending' ? 'awaiting_payment' : 'not_earned'),
          settlementCashAmount: commission?.settlement_cash_amount || 0,
          settlementOffsetAmount: commission?.settlement_offset_amount || 0,
          createdAt: row.created_at, settledAt: commission?.settled_at || null,
        }
      }),
    })
  }

  async function updatePartner(req, res, id) {
    const session = await requireRole(req, res, 'admin')
    if (!session) return true
    if (!validUuid(id)) throw fail(400, 'Choose a valid customer account.')
    const body = await readBody(req)
    const enabled = body.enabled === true
    const commissionPercent = Number(body.commissionPercent)
    const signupCashback = Number(body.signupCashback)
    if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 100
      || !Number.isSafeInteger(signupCashback) || signupCashback < 0 || signupCashback > 100_000_000) {
      throw fail(400, 'Enter a commission rate from 0% to 100% and a valid cashback amount in naira.')
    }
    const users = await dbRequest('app_users', { query: {
      select: 'id,name,email,role,is_referral_partner,referral_code,referral_commission_percent,referral_signup_cashback,referral_phone', id: `eq.${id}`, role: 'eq.customer', limit: '1',
    } })
    const user = users?.[0]
    if (!user) throw fail(404, 'That customer account could not be found.')
    if (enabled && !user.referral_phone) throw fail(409, 'Ask the customer to add a unique phone number in their account profile before upgrading them.')
    let code = user.referral_code
    if (enabled && !code) {
      const base = referralSlug(user.name)
      code = base
      let suffix = 2
      while (suffix < 1000) {
        const existing = await dbRequest('app_users', { query: { select: 'id', referral_code: `eq.${code}`, limit: '1' } })
        if (!existing?.length) break
        code = `${base}-${suffix++}`
      }
      if (suffix >= 1000) throw fail(409, 'A unique referral link could not be created. Try again.')
    }
    const updated = await dbRequest('app_users', {
      method: 'PATCH', returning: true,
      query: { id: `eq.${id}`, select: 'id,name,email,is_referral_partner,referral_code,referral_commission_percent,referral_signup_cashback' },
      body: {
        is_referral_partner: enabled, referral_code: code || null,
        referral_commission_percent: commissionPercent, referral_signup_cashback: signupCashback,
      },
    })
    const row = updated?.[0]
    let emailSent = true
    if (row?.is_referral_partner && typeof sendEmail === 'function') {
      const firstName = String(row.name || 'there').trim().split(/\s+/)[0]
      const referralLink = `${frontendUrl}/${row.referral_code}/register`
      const subject = 'Your Badoo Worldwide referral partner details'
      const text = `Hi ${firstName},\n\nHere are your referral partner details. You will earn ${Number(row.referral_commission_percent)}% commission on every paid order placed by customers who register through your referral link.\n\nThose customers will receive ${Number(row.referral_signup_cashback).toLocaleString('en-NG')} naira cashback in their wallet after they verify their email.\n\nYour referral link: ${referralLink}\n\nBadoo Worldwide`
      const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#171717"><p>Hi ${escapeHtml(firstName)},</p><p>Your account is now set up as a referral partner.</p><p>You will earn <strong>${Number(row.referral_commission_percent)}%</strong> commission on every paid order placed by customers who register through your referral link.</p><p>Those customers will receive <strong>₦${Number(row.referral_signup_cashback).toLocaleString('en-NG')}</strong> cashback in their wallet after they verify their email.</p><p><a href="${escapeHtml(referralLink)}">${escapeHtml(referralLink)}</a></p><p>Badoo Worldwide</p></div>`
      const htmlSafeCashback = Number(row.referral_signup_cashback).toLocaleString('en-NG')
      const htmlWithSafeCurrency = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#171717"><p>Hi ${escapeHtml(firstName)},</p><p>Here are your referral partner details.</p><p>You will earn <strong>${Number(row.referral_commission_percent)}%</strong> commission on every paid order placed by customers who register through your referral link.</p><p>Those customers will receive <strong>&#8358;${htmlSafeCashback}</strong> cashback in their wallet after they verify their email.</p><p><a href="${escapeHtml(referralLink)}">${escapeHtml(referralLink)}</a></p><p>Badoo Worldwide</p></div>`
      try {
        await sendEmail({ to: row.email, subject, html: htmlWithSafeCurrency, text })
      } catch (error) {
        emailSent = false
        console.error('Could not send referral partner details email:', error)
      }
    } else if (row?.is_referral_partner) {
      emailSent = false
    }
    return send(res, 200, { emailSent, partner: row ? {
      ...userMap(row), enabled: row.is_referral_partner,
      referralCode: row.referral_code, referralLink: row.referral_code ? `${frontendUrl}/${row.referral_code}/register` : null,
      commissionPercent: Number(row.referral_commission_percent), signupCashback: row.referral_signup_cashback,
    } : null })
  }

  async function settle(req, res) {
    const session = await requireRole(req, res, 'admin')
    if (!session) return true
    const body = await readBody(req)
    const ids = Array.isArray(body.commissionIds) ? [...new Set(body.commissionIds)] : []
    if (!ids.length || ids.length > 200 || ids.some((id) => !validUuid(id))) {
      throw fail(400, 'Select one or more unsettled referral orders.')
    }
    const amountPaid = Number(body.amountPaid)
    const payoutReference = typeof body.payoutReference === 'string' ? body.payoutReference.trim() : ''
    if (!Number.isSafeInteger(amountPaid) || amountPaid < 0 || payoutReference.length > 120) {
      throw fail(400, 'Enter a valid settlement amount and payment reference.')
    }
    const result = await dbRequest('rpc/app_settle_referral_commissions', {
      method: 'POST', body: {
        p_commission_ids: ids, p_admin_id: session.user.id,
        p_amount_paid: amountPaid, p_payout_reference: payoutReference,
      },
    })
    if (!result?.ok) return send(res, 409, { error: result?.message || 'Could not record the settlement.', amountDue: result?.amountDue })
    return send(res, 200, result)
  }

  return async function handleReferrals(req, res, url) {
    const publicMatch = url.pathname.match(/^\/api\/referrals\/([a-z0-9-]+)$/i)
    if (req.method === 'GET' && publicMatch && publicMatch[1] !== 'me') { await publicReferral(req, res, publicMatch[1]); return true }
    if (req.method === 'GET' && url.pathname === '/api/wallet') { await wallet(req, res); return true }
    if (req.method === 'GET' && url.pathname === '/api/referrals/me') { await customerReferrals(req, res); return true }
    if (req.method === 'GET' && url.pathname === '/api/admin/referrals') { await adminReferrals(req, res); return true }
    const partnerMatch = url.pathname.match(/^\/api\/admin\/customers\/([a-f\d-]{36})\/referral$/i)
    if (req.method === 'PATCH' && partnerMatch) { await updatePartner(req, res, partnerMatch[1]); return true }
    if (req.method === 'POST' && url.pathname === '/api/admin/referrals/settle') { await settle(req, res); return true }
    return false
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}
