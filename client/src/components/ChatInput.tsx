import { ArrowUp, Square } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { useChat } from '../context/ChatContext'

export default function ChatInput() {
  const { loading, isStreaming, sendMessage, stopMessage } = useChat()
  const [text, setText] = useState('')

  const canSend = text.trim() !== '' && !isStreaming && !loading

  function handleSubmit(e?: FormEvent) {
    e?.preventDefault()
    if (!canSend) return
    sendMessage(text.trim())
    setText('')
  }

  function handleKeyDown(e: KeyboardEvent) {
    // Shift + Enter makes a new line
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-5">
      <div className="flex items-end gap-2 rounded-[26px] border border-line bg-surface p-1.5 pl-5 shadow-card focus-within:border-link">
        <textarea
          rows={1}
          value={text}
          aria-label="Your question"
          placeholder="Ask a question"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          className="field-sizing-content max-h-44 flex-1 resize-none py-2 text-base outline-none placeholder:text-muted"
        />
        {isStreaming ? (
          <button
            type="button"
            aria-label="Stop answer"
            onClick={stopMessage}
            className="btn-secondary size-10 p-0"
          >
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send question"
            disabled={!canSend}
            className="btn-primary size-10 p-0"
          >
            <ArrowUp size={20} />
          </button>
        )}
      </div>
    </form>
  )
}
