import { describe, expect, it } from 'vitest'
import { getAIProvider } from '@/lib/ai/providerRegistry'

describe('AI provider governance', () => {
  it('defaults to a provider-free deployment', () => {
    const provider = getAIProvider({})
    expect(provider.id).toBe('none')
    expect(provider.external).toBe(false)
    expect(provider.isConfigured()).toBe(true)
  })

  it('does not activate an external provider from a legacy API key', () => {
    const provider = getAIProvider({ ANTHROPIC_API_KEY: 'not-used' })
    expect(provider.id).toBe('none')
  })

  it('blocks external providers that have no approved adapter', async () => {
    const provider = getAIProvider({ AI_PROVIDER: 'anthropic' })
    expect(provider.isConfigured()).toBe(false)
    await expect(provider.complete({ messages: [] })).rejects.toThrow('not approved')
  })

  it('rejects unknown provider names', () => {
    expect(() => getAIProvider({ AI_PROVIDER: 'unknown' })).toThrow('Unsupported AI provider')
  })
})
