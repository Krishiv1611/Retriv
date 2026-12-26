import { FileText, Upload } from 'lucide-react'
import { useState, type DragEvent, type FormEvent } from 'react'
import { useDocuments } from '../context/DocumentContext'
import { getErrorMessage } from '../http/makeHttp'
import Modal from './Modal'
import Tabs from './Tabs'

const MAX_SIZE = 10 * 1024 * 1024

export default function UploadModal({ onClose }: { onClose: () => void }) {
  const { addFile, addWebLink } = useDocuments()
  const [tab, setTab] = useState<'file' | 'link'>('file')
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [dragging, setDragging] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function pickFile(picked?: File) {
    if (!picked) return
    setError('')
    setFile(null)

    if (!/\.(pdf|txt|md)$/i.test(picked.name)) {
      return setError('Choose a PDF, TXT or Markdown (.md) file.')
    }
    if (picked.size > MAX_SIZE) {
      return setError('This file is larger than 10 MB. Choose a smaller one.')
    }
    setFile(picked)
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    pickFile(e.dataTransfer.files[0])
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (tab === 'file' && file) await addFile(file)
      if (tab === 'link') await addWebLink(url.trim())
      onClose()
    } catch (error) {
      setError(getErrorMessage(error))
      setSaving(false)
    }
  }

  const canSubmit = tab === 'file' ? file !== null : url.trim() !== ''

  return (
    <Modal title="Add document" onClose={onClose}>
      <Tabs
        label="Document source"
        value={tab}
        onChange={(value) => {
          setTab(value)
          setError('')
        }}
        options={[
          { value: 'file', label: 'File' },
          { value: 'link', label: 'Web link' },
        ]}
      />

      <form onSubmit={handleSubmit} className="mt-4">
        {tab === 'file' ? (
          <label
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex h-40 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 text-center transition-colors focus-within:outline-2 focus-within:outline-link ${
              dragging ? 'border-link bg-hover' : 'border-muted hover:bg-hover'
            }`}
          >
            <input
              type="file"
              accept=".pdf,.txt,.md"
              className="sr-only"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
            {file ? <FileText size={24} /> : <Upload size={24} className="text-muted" />}
            <span className="mt-2.5 line-clamp-2 font-medium [overflow-wrap:anywhere]">
              {file ? file.name : 'Choose a file or drop it here'}
            </span>
            <span className="mt-0.5 text-sm text-muted">
              {file ? 'Click to choose another file' : 'PDF, TXT or Markdown, up to 10 MB'}
            </span>
          </label>
        ) : (
          <div className="h-40">
            <label htmlFor="url-input" className="mb-1.5 block text-sm font-medium">
              Page address
            </label>
            <input
              id="url-input"
              type="url"
              autoFocus
              className="input"
              value={url}
              placeholder="https://example.com/article"
              onChange={(e) => setUrl(e.target.value)}
            />
            <p className="mt-2 text-sm text-muted">The page must be public, without a login.</p>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={!canSubmit || saving} className="btn-primary">
            {saving ? 'Adding…' : 'Add'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
