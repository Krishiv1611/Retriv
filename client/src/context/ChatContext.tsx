import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import * as api from '../api/chats'
import { getErrorMessage } from '../http/makeHttp'
import type { MessageType } from '../types'

type ChatContextType = {
  messages: MessageType[]
  loading: boolean
  error: string
  isStreaming: boolean
  sendMessage: (text: string) => Promise<void>
  retryMessage: () => void
  stopMessage: () => void
  removeMessage: (chatId: string) => Promise<void>
  clearMessages: () => Promise<void>
}

const ChatContext = createContext<ChatContextType | null>(null)

type Props = { projectId: string; children: ReactNode }

export function ChatProvider({ projectId, children }: Props) {
  const [messages, setMessages] = useState<MessageType[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)

  const isStreaming = messages.some((m) => m.status === 'streaming')

  useEffect(() => {
    let ignore = false

    api
      .getChats(projectId)
      .then((data) => {
        if (!ignore) setMessages(data)
      })
      .catch((error) => {
        if (!ignore) setError(getErrorMessage(error))
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [projectId])

  function updateMessage(id: string, update: (message: MessageType) => MessageType) {
    setMessages((prev) => prev.map((m) => (m._id === id ? update(m) : m)))
  }

  async function sendMessage(text: string) {
    const question: MessageType = { _id: crypto.randomUUID(), role: 'user', content: text }
    const answer: MessageType = {
      _id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      thinking: '',
      status: 'streaming',
    }
    setMessages((prev) => [...prev, question, answer])

    const abort = new AbortController()
    controller.current = abort
    let finished = false

    try {
      await api.streamChat(projectId, text, abort.signal, (event) => {
        if (event.type === 'content') {
          updateMessage(answer._id, (m) => ({ ...m, content: m.content + event.content }))
        } else if (event.type === 'thinking') {
          updateMessage(answer._id, (m) => ({ ...m, thinking: m.thinking + event.content }))
        } else if (event.type === 'error') {
          throw new Error(event.content)
        } else {
          finished = true
        }
      })
      if (!finished) throw new Error('The connection was lost.')
    } catch (error) {
      updateMessage(answer._id, (m) =>
        abort.signal.aborted
          ? { ...m, status: 'stopped' }
          : { ...m, status: 'error', error: getErrorMessage(error) },
      )
      return
    }

    // load the saved messages so they have their real ids from the database
    try {
      setMessages(await api.getChats(projectId))
    } catch {
      updateMessage(answer._id, (m) => ({ ...m, status: undefined }))
    }
  }

  function retryMessage() {
    const question = messages.at(-2)
    if (!question) return
    setMessages((prev) => prev.slice(0, -2))
    sendMessage(question.content)
  }

  function stopMessage() {
    controller.current?.abort()
  }

  async function removeMessage(chatId: string) {
    await api.deleteChat(chatId)
    setMessages((prev) => prev.filter((m) => m._id !== chatId))
  }

  async function clearMessages() {
    await api.clearChats(projectId)
    setMessages([])
  }

  return (
    <ChatContext.Provider
      value={{
        messages,
        loading,
        error,
        isStreaming,
        sendMessage,
        retryMessage,
        stopMessage,
        removeMessage,
        clearMessages,
      }}
    >
      {children}
    </ChatContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChat() {
  const context = useContext(ChatContext)
  if (!context) throw new Error('useChat must be used inside ChatProvider')
  return context
}
