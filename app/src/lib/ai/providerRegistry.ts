import { DisabledAIProvider } from './providers/disabled'
import { UnapprovedExternalProvider } from './providers/unapprovedExternal'
import type { AIProvider, AIProviderId } from './types'

const externalProviderIds = new Set<AIProviderId>(['openai', 'anthropic', 'gemini', 'azure-openai'])

export function getAIProvider(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): AIProvider {
  const configured = (environment.AI_PROVIDER || 'none').trim().toLowerCase() as AIProviderId
  if (configured === 'none') return new DisabledAIProvider()
  if (externalProviderIds.has(configured)) return new UnapprovedExternalProvider(configured as Exclude<AIProviderId, 'none' | 'local'>)
  if (configured === 'local') {
    throw new Error('Local LLM provider selected but no approved local adapter is installed')
  }
  throw new Error(`Unsupported AI provider: ${configured}`)
}

export type { AIProvider, AIProviderId, AIRequest, AIResponse } from './types'
