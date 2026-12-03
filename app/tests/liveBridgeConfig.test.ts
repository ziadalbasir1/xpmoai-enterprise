import { afterEach, describe, expect, it, vi } from 'vitest'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

describe('getBridgeConfig', () => {
  afterEach(() => vi.unstubAllEnvs())

  function clearBridgeEnvironment() {
    vi.stubEnv('BRIDGE_URL', '')
    vi.stubEnv('BRIDGE_BASE_URL', '')
    vi.stubEnv('BRIDGE_TOKEN', '')
    vi.stubEnv('AUTH_TOKEN', '')
  }

  it('prefers and trims the current variable names', () => {
    clearBridgeEnvironment()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('BRIDGE_URL', ' https://current.example/ ')
    vi.stubEnv('BRIDGE_BASE_URL', 'https://legacy.example')
    vi.stubEnv('BRIDGE_TOKEN', ' current-token ')
    vi.stubEnv('AUTH_TOKEN', 'legacy-token')

    const config = getBridgeConfig()

    expect(config.url).toBe('https://current.example')
    expect(config.token).toBe('current-token')
    expect(config.headers['x-auth-token']).toBe('current-token')
  })

  it('supports the legacy installation variable names', () => {
    clearBridgeEnvironment()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('BRIDGE_BASE_URL', ' https://legacy.example/ ')
    vi.stubEnv('AUTH_TOKEN', ' legacy-token ')

    expect(getBridgeConfig()).toMatchObject({
      url: 'https://legacy.example',
      token: 'legacy-token',
      headers: { 'x-auth-token': 'legacy-token' },
    })
  })

  it('uses localhost only in development', () => {
    clearBridgeEnvironment()
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('AUTH_TOKEN', 'test-token')

    expect(getBridgeConfig().url).toBe('http://127.0.0.1:3100')
  })

  it('rejects a missing production URL', () => {
    clearBridgeEnvironment()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('AUTH_TOKEN', 'test-token')

    expect(() => getBridgeConfig()).toThrow('set BRIDGE_URL or BRIDGE_BASE_URL')
  })

  it('rejects a missing token in every environment', () => {
    clearBridgeEnvironment()
    vi.stubEnv('NODE_ENV', 'development')

    expect(() => getBridgeConfig()).toThrow('set BRIDGE_TOKEN or AUTH_TOKEN')
  })
})
