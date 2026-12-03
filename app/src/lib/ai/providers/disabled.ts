import type { AIProvider, AIProviderId, AIRequest, AIResponse } from '../types'

export class DisabledAIProvider implements AIProvider {
  readonly external = false
  readonly id: AIProviderId = 'none'

  isConfigured(): boolean {
    return true
  }

  async complete(_request: AIRequest): Promise<AIResponse> {
    throw new Error('No generative AI provider is configured; rule-based features remain available')
  }
}
