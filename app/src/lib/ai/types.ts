export type AIProviderId = 'none' | 'local' | 'openai' | 'anthropic' | 'gemini' | 'azure-openai'

export interface AIMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AIRequest {
  messages: AIMessage[]
  model?: string
  temperature?: number
}

export interface AIResponse {
  provider: AIProviderId
  model: string
  content: string
}

export interface AIProvider {
  readonly id: AIProviderId
  readonly external: boolean
  isConfigured(): boolean
  complete(request: AIRequest): Promise<AIResponse>
}
