import { makeHttpReq } from '../http/makeHttp'
import type { LlmProviderType, LlmSettingType } from '../types'

type SettingResponseType = { setting: LlmSettingType | null }
type ModelsResponseType = { models: string[]; defaultModel: string }

export function getLlmSetting() {
  return makeHttpReq<SettingResponseType>('GET', '/settings/llm')
}

// an empty apiKey means: use the key that is already saved
export function getModels(provider: LlmProviderType, apiKey: string) {
  return makeHttpReq<ModelsResponseType>('POST', '/settings/llm/models', { provider, apiKey })
}

type SaveSettingType = {
  provider: LlmProviderType
  model: string
  complexModel: string // empty means: the same as model
  apiKey: string
}

export function saveLlmSetting(input: SaveSettingType) {
  return makeHttpReq<SettingResponseType>('POST', '/settings/llm', input)
}

export function deleteLlmSetting() {
  return makeHttpReq('DELETE', '/settings/llm')
}
