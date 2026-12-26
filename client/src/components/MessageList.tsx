import { useEffect, useRef } from 'react'
import { useChat } from '../context/ChatContext'
import ErrorState from './ErrorState'
import MessageBubble from './MessageBubble'
import Spinner from './Spinner'

export default function MessageList() {
  const { messages, loading, error } = useChat()
  const listRef = useRef<HTMLDivElement>(null)
  const isAtBottom = useRef(true)
  const messageCount = useRef(0)

  // follow the answer while it streams, but not when the user scrolled up to read
  useEffect(() => {
    const list = listRef.current
    const hasNewMessage = messages.length > messageCount.current
    messageCount.current = messages.length

    if (list && (isAtBottom.current || hasNewMessage)) {
      list.scrollTop = list.scrollHeight
    }
  }, [messages])

  function handleScroll() {
    const list = listRef.current!
    isAtBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 60
  }

  if (loading || error || messages.length === 0) {
    return (
      <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto">
        {loading ? (
          <Spinner />
        ) : error ? (
          <ErrorState
            title="Couldn't load this chat"
            message={error}
            onRetry={() => window.location.reload()}
          />
        ) : (
          <div className="px-6 text-center">
            <h2 className="text-2xl">Ask about your documents</h2>
            <p className="mx-auto mt-2 max-w-sm text-muted">
              Answers come from the documents in this project.
            </p>
          </div>
        )}
      </div>
    )
  }

  return (
    <div ref={listRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-y-auto">
      <ul className="mx-auto max-w-3xl space-y-2.5 px-5 py-6">
        {messages.map((message, index) => (
          <MessageBubble
            key={message._id}
            message={message}
            isLast={index === messages.length - 1}
          />
        ))}
      </ul>
    </div>
  )
}
