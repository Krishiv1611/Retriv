export type UserType = {
  _id: string
  name: string
  email: string
  image?: string
}

export type ProjectType = {
  _id: string
  title: string
  createdAt: string
}

export type DocumentType = {
  _id: string
  fileName: string
  summary: string
  studyGuide: string
  visualGraph: string
  projectId: string
  createdAt: string
}

export type ReportType = 'summary' | 'studyGuide' | 'visualGraph'

export type LlmProviderType = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter'

export type LlmSettingType = {
  provider: LlmProviderType
  model: string
  complexModel: string
  keyHint: string
}

export type MessageType = {
  _id: string
  role: 'user' | 'assistant'
  content: string
  thinking?: string
  // only used in the browser, never saved in the database
  status?: 'streaming' | 'stopped' | 'error'
  error?: string
}

export type ChatEventType = {
  type: 'content' | 'thinking' | 'done' | 'error'
  content: string
  done: boolean
}
