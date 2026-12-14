export function userFriendlyError(value: unknown, fallback = 'We couldn’t complete that request. Please try again shortly.') {
  const message = typeof value === 'string' ? value.trim() : ''
  if (!message) return fallback

  const lower = message.toLowerCase()
  if (/public store url|frontend_url/.test(lower)) {
    return 'Bachs checkout cannot return to localhost. Set FRONTEND_URL in server/.env to your public storefront URL or a secure tunnel URL, then restart the API.'
  }
  if (/cannot reach the server|failed to fetch|networkerror|network request failed/.test(lower)) {
    return 'We couldn’t connect. Check your internet connection and try again.'
  }
  if (/origin not allowed|access-control|cors/.test(lower)) {
    return 'We couldn’t connect to the shop. Refresh the page and try again.'
  }
  if (/invalid json body|request body is too large/.test(lower)) {
    return 'We couldn’t process that request. Please check the information and try again.'
  }
  if (/app_carts|customer cart storage|customer carts migration/.test(lower)) {
    return 'Your cart is safe on this device, but we couldn’t sync it to your account yet. Please try again shortly.'
  }
  if (/please ask your administrator/.test(lower)) return message
  if (/app_products|products migration/.test(lower)) {
    return 'The shop is being set up. Please try again shortly.'
  }
  if (/app_users|app_sessions|app_email_tokens|app_wallet_transactions|app_referral_commissions/.test(lower)) {
    return 'Account services are temporarily unavailable. Please try again shortly.'
  }
  if (/sendliberty|resend|email delivery.*not configured|sendliberty_api_key/.test(lower)) {
    return 'Email delivery is temporarily unavailable. Please try again later.'
  }
  if (/r2_|image storage.*not configured|server\/\.env|set [a-z0-9_]+/.test(lower)) {
    return 'This feature is temporarily unavailable. Please try again later.'
  }
  if (/schema cache|pgrst\d{3}|postgrest|postgresql|supabase returned/.test(lower)) {
    return 'We couldn’t complete that request. Please try again shortly.'
  }
  if (/^supabase returned http \d+\.$|^something went wrong/.test(lower)) return fallback

  return message
}
