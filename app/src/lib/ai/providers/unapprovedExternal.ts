import type { AIProvider, AIProviderId, AIRequest, AIResponse } from '../types'

export class UnapprovedExternalProvider implements AIProvider {
  readonly external = true

  constructor(readonly id: Exclude<AIProviderId, 'none' | 'local'>) {}

  isConfigured(): boolean {
    return false
  }

  async complete(_request: AIRequest): Promise<AIResponse> {
    throw new Error(
      `AI provider "${this.id}" is not approved or implemented. Owner approval and a reviewed adapter are required.`,
    )
  }
}
