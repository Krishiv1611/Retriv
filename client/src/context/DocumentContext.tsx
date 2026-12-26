import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from 'react-toastify'
import * as api from '../api/documents'
import { getErrorMessage } from '../http/makeHttp'
import type { DocumentType, ReportType } from '../types'

const REFRESH_EVERY = 15000

type DocumentContextType = {
  documents: DocumentType[]
  loading: boolean
  error: string
  openedDoc: DocumentType | undefined
  generating: string[]
  openDocument: (docId: string) => void
  closeDocument: () => void
  addFile: (file: File) => Promise<void>
  addWebLink: (url: string) => Promise<void>
  renameDocument: (docId: string, fileName: string) => Promise<void>
  removeDocument: (docId: string) => Promise<void>
  generateReport: (docId: string, type: ReportType) => Promise<void>
}

const DocumentContext = createContext<DocumentContextType | null>(null)

type Props = { projectId: string; children: ReactNode }

export function DocumentProvider({ projectId, children }: Props) {
  const [documents, setDocuments] = useState<DocumentType[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [openedId, setOpenedId] = useState('')
  const [generating, setGenerating] = useState<string[]>([])
  const uploaded = useRef<DocumentType[]>([])

  useEffect(() => {
    let ignore = false

    async function fetchDocuments() {
      try {
        const data = await api.getDocuments(projectId)
        if (ignore) return
        setDocuments(data)
        setError('')

        // when the background job fails, the server deletes the document
        uploaded.current = uploaded.current.filter((doc) => {
          const exists = data.some((d) => d._id === doc._id)
          if (!exists) toast.error(`Couldn't process "${doc.fileName}". Try adding it again.`)
          return exists
        })
      } catch (error) {
        if (!ignore) setError(getErrorMessage(error))
      }
      if (!ignore) setLoading(false)
    }

    fetchDocuments()
    const timer = setInterval(fetchDocuments, REFRESH_EVERY)

    return () => {
      ignore = true
      clearInterval(timer)
    }
  }, [projectId])

  function addUploaded(doc: DocumentType) {
    setDocuments((prev) => [doc, ...prev.filter((d) => d._id !== doc._id)])
    uploaded.current.push(doc)
    toast.success('Document added. It can take a minute before you can ask about it.')
  }

  async function addFile(file: File) {
    const { doc } = await api.uploadFile(projectId, file)
    addUploaded(doc)
  }

  async function addWebLink(url: string) {
    const { doc } = await api.uploadWebLink(projectId, url)
    addUploaded(doc)
  }

  function replaceDocument(updated: DocumentType) {
    setDocuments((prev) => prev.map((d) => (d._id === updated._id ? updated : d)))
  }

  async function renameDocument(docId: string, fileName: string) {
    replaceDocument(await api.renameDocument(docId, fileName))
  }

  async function removeDocument(docId: string) {
    await api.deleteDocument(docId)
    uploaded.current = uploaded.current.filter((d) => d._id !== docId)
    setDocuments((prev) => prev.filter((d) => d._id !== docId))
  }

  async function generateReport(docId: string, type: ReportType) {
    const key = `${docId}-${type}`
    setGenerating((prev) => [...prev, key])
    try {
      replaceDocument(await api.generateReport(docId, projectId, type))
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
    setGenerating((prev) => prev.filter((k) => k !== key))
  }

  return (
    <DocumentContext.Provider
      value={{
        documents,
        loading,
        error,
        openedDoc: documents.find((d) => d._id === openedId),
        generating,
        openDocument: setOpenedId,
        closeDocument: () => setOpenedId(''),
        addFile,
        addWebLink,
        renameDocument,
        removeDocument,
        generateReport,
      }}
    >
      {children}
    </DocumentContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDocuments() {
  const context = useContext(DocumentContext)
  if (!context) throw new Error('useDocuments must be used inside DocumentProvider')
  return context
}
