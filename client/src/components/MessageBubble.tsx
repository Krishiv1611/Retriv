import { Check, Copy, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'react-toastify'
import { useChat } from '../context/ChatContext'
import { getErrorMessage } from '../http/makeHttp'
import type { MessageType } from '../types'
import Markdown from './Markdown'

type Props = { message: MessageType; isLast: boolean }

export default function MessageBubble({ message, isLast }: Props) {
  const { retryMessage, removeMessage } = useChat()
  const [copied, setCopied] = useState(false)

  const isUser = message.role === 'user'
  const isStreaming = message.status === 'streaming'
  // messages from the database have a 24 characters id
  const isSaved = message._id.length === 24

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error("Couldn't copy the message.")
    }
  }

  async function handleDelete() {
    try {
      await removeMessage(message._id)
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  return (
    <li className={`group flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      {isUser ? (
        <p className="max-w-[85%] rounded-[20px] bg-accent px-4 py-2.5 whitespace-pre-wrap text-white [overflow-wrap:anywhere]">
          {message.content}
        </p>
      ) : (
        <div className="w-full">
          {message.thinking && (
            <details className="mb-3 text-sm text-muted">
              <summary className="w-fit cursor-pointer">Reasoning</summary>
              <p className="mt-2 border-l-2 border-line pl-3 whitespace-pre-wrap">
                {message.thinking}
              </p>
            </details>
          )}

          {message.content && <Markdown content={message.content} />}

          {isStreaming && !message.content && (
            <p role="status" className="animate-pulse text-muted">
              Searching your documents…
            </p>
          )}

          {message.status === 'stopped' && (
            <p className="mt-2 text-sm text-muted">You stopped this answer, so it wasn't saved.</p>
          )}

          {message.status === 'error' && (
            <div role="alert" className="mt-2 rounded-2xl bg-surface p-4 shadow-card">
              <p className="font-medium">Couldn't finish this answer</p>
              <p className="mt-0.5 line-clamp-4 text-sm text-muted [overflow-wrap:anywhere]">
                {message.error}
              </p>
              {isLast && (
                <button
                  type="button"
                  onClick={retryMessage}
                  className="btn-secondary mt-3 h-9 px-4 text-sm"
                >
                  <RotateCcw size={15} />
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {!isStreaming && message.content && (
        <div className="mt-1 -ml-2 flex transition-opacity focus-within:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100">
          <button type="button" aria-label="Copy message" onClick={handleCopy} className="icon-btn">
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
          {isSaved && (
            <button
              type="button"
              aria-label="Delete message"
              onClick={handleDelete}
              className="icon-btn"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      )}
    </li>
  )
}
