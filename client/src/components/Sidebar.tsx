import { ChevronLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDocuments } from '../context/DocumentContext'
import DocumentItem from './DocumentItem'
import UploadModal from './UploadModal'
import UserMenu from './UserMenu'

type Props = { open: boolean; onClose: () => void }

export default function Sidebar({ open, onClose }: Props) {
  const { user } = useAuth()
  const { documents, loading, error } = useDocuments()
  const [uploading, setUploading] = useState(false)

  return (
    <>
      {open && <div onClick={onClose} className="fixed inset-0 z-20 bg-black/40 md:hidden" />}

      <aside
        className={`fixed inset-y-0 left-0 z-30 w-72 shrink-0 flex-col border-r border-line bg-canvas md:static md:flex ${
          open ? 'flex' : 'hidden'
        }`}
      >
        <div className="flex h-14 shrink-0 items-center px-3">
          <Link
            to="/"
            className="flex h-9 items-center gap-1 rounded-full pr-3 pl-1.5 text-link hover:bg-hover"
          >
            <ChevronLeft size={19} />
            Projects
          </Link>
        </div>

        <div className="flex items-center justify-between py-1 pr-3 pl-6">
          <h2 className="text-sm text-muted">Documents</h2>
          <button
            type="button"
            aria-label="Add document"
            title="Add document"
            onClick={() => setUploading(true)}
            className="icon-btn"
          >
            <Plus size={19} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {error && documents.length === 0 ? (
            <p className="px-3 py-2 text-sm text-danger">{error}</p>
          ) : loading ? (
            <p className="px-3 py-2 text-sm text-muted">Loading documents…</p>
          ) : documents.length === 0 ? (
            <div className="px-3 py-2 text-sm text-muted">
              <p>Add a PDF, a text file or a web page to ask questions about it.</p>
              <button
                type="button"
                onClick={() => setUploading(true)}
                className="btn-primary mt-4 h-9 px-4"
              >
                Add document
              </button>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {documents.map((document) => (
                <DocumentItem key={document._id} document={document} onOpen={onClose} />
              ))}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3 border-t border-line p-4">
          <UserMenu />
          <span className="truncate font-medium">{user?.name}</span>
        </div>
      </aside>

      {uploading && <UploadModal onClose={() => setUploading(false)} />}
    </>
  )
}
