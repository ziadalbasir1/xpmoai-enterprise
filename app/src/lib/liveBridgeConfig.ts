export function getBridgeConfig() {
  const bridgeUrl = (process.env.BRIDGE_URL || '').trim()
  const bridgeBaseUrl = (process.env.BRIDGE_BASE_URL || '').trim()
  const bridgeToken = (process.env.BRIDGE_TOKEN || '').trim()
  const authToken = (process.env.AUTH_TOKEN || '').trim()
  const configuredUrl = bridgeUrl || bridgeBaseUrl
  const token = bridgeToken || authToken
  const isProduction = process.env.NODE_ENV === 'production'

  if (!configuredUrl && isProduction) {
    throw new Error('Bridge URL is not configured: set BRIDGE_URL or BRIDGE_BASE_URL')
  }
  if (!token) {
    throw new Error('Bridge token is not configured: set BRIDGE_TOKEN or AUTH_TOKEN')
  }

  if (!configuredUrl && process.env.NODE_ENV !== 'development') {
    throw new Error('Bridge URL is not configured: set BRIDGE_URL or BRIDGE_BASE_URL')
  }

  const url = (configuredUrl || 'http://127.0.0.1:3100').replace(/\/+$/, '')

  return {
    url,
    token,
    headers: { 'x-auth-token': token, Accept: 'application/json' },
  }
}
