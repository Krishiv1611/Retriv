import { apiUrl, getResponseError, makeHttpReq } from '../http/makeHttp'
import type { ChatEventType, MessageType } from '../types'

export function getChats(projectId: string) {
  return makeHttpReq<MessageType[]>('GET', `/chat/project/${projectId}`)
}

export function clearChats(projectId: string) {
  return makeHttpReq('DELETE', `/chat/project/${projectId}`)
}

export function deleteChat(chatId: string) {
  return makeHttpReq('DELETE', `/chat/${chatId}`)
}

// The server answers with lines like: data: {"type":"content","content":"Hi","done":false}
export async function streamChat(
  projectId: string,
  message: string,
  signal: AbortSignal,
  onEvent: (event: ChatEventType) => void,
) {
  const response = await fetch(`${apiUrl}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ projectId, message }),
    signal,
  })

  if (!response.ok || !response.body) {
    throw await getResponseError(response)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const events = buffer.split('\n\n')
    // the last part can be cut in the middle, so keep it for the next round
    buffer = events.pop() ?? ''

    for (const event of events) {
      if (event.startsWith('data: ')) {
        onEvent(JSON.parse(event.slice(6)))
      }
    }
  }
}
