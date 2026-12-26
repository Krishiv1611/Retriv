import { PanelLeft, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import ChatInput from '../components/ChatInput'
import ConfirmModal from '../components/ConfirmModal'
import ErrorState from '../components/ErrorState'
import MessageList from '../components/MessageList'
import ReportPanel from '../components/ReportPanel'
import Sidebar from '../components/Sidebar'
import Spinner from '../components/Spinner'
import { ChatProvider, useChat } from '../context/ChatContext'
import { DocumentProvider, useDocuments } from '../context/DocumentContext'
import { useProjects } from '../context/ProjectContext'

export default function ChatPage() {
  const { projectId } = useParams()
  const { projects, loading, error, fetchProjects } = useProjects()
  const navigate = useNavigate()
  const project = projects.find((p) => p._id === projectId)

  if (!project) {
    return (
      <div className="grid min-h-dvh place-items-center">
        {loading ? (
          <Spinner />
        ) : error ? (
          <ErrorState title="Couldn't load this project" message={error} onRetry={fetchProjects} />
        ) : (
          <div className="px-6 text-center">
            <h1 className="text-xl">Project not found</h1>
            <p className="mt-1.5 text-muted">It may have been deleted.</p>
            <button type="button" onClick={() => navigate('/')} className="btn-primary mt-5">
              Go to projects
            </button>
          </div>
        )}
      </div>
    )
  }

  // the key gives every project a fresh chat and a fresh list of documents
  return (
    <DocumentProvider key={project._id} projectId={project._id}>
      <ChatProvider projectId={project._id}>
        <ChatView title={project.title} />
      </ChatProvider>
    </DocumentProvider>
  )
}

function ChatView({ title }: { title: string }) {
  const { openedDoc } = useDocuments()
  const { messages, isStreaming, clearMessages } = useChat()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [clearing, setClearing] = useState(false)

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 md:pl-5">
          <button
            type="button"
            aria-label="Show documents"
            onClick={() => setSidebarOpen(true)}
            className="icon-btn md:hidden"
          >
            <PanelLeft size={19} />
          </button>
          <h1 className="min-w-0 flex-1 truncate">{title}</h1>
          {messages.length > 0 && (
            <button
              type="button"
              aria-label="Clear chat"
              title="Clear chat"
              disabled={isStreaming}
              onClick={() => setClearing(true)}
              className="icon-btn"
            >
              <Trash2 size={17} />
            </button>
          )}
        </header>

        <MessageList />
        <ChatInput />
      </main>

      {openedDoc && <ReportPanel key={openedDoc._id} document={openedDoc} />}

      {clearing && (
        <ConfirmModal
          title="Clear chat?"
          message="Every message in this project will be deleted. Your documents will stay. You can't undo this."
          buttonText="Clear chat"
          onConfirm={clearMessages}
          onClose={() => setClearing(false)}
        />
      )}
    </div>
  )
}
