import { makeHttpReq } from '../http/makeHttp'
import type { DocumentType, ReportType } from '../types'

type UploadResponseType = { doc: DocumentType; jobId: string; status: string }

export function getDocuments(projectId: string) {
  return makeHttpReq<DocumentType[]>('GET', `/docs/project/${projectId}`)
}

export function getDocument(docId: string) {
  return makeHttpReq<DocumentType>('GET', `/docs/${docId}`)
}

export function uploadFile(projectId: string, file: File) {
  const isPdf = file.name.toLowerCase().endsWith('.pdf')
  const formData = new FormData()
  formData.append('projectId', projectId)
  formData.append('file', file)

  return makeHttpReq<UploadResponseType>(
    'POST',
    isPdf ? '/docs/pdf' : '/docs/txt-or-markdown',
    formData,
  )
}

export function uploadWebLink(projectId: string, url: string) {
  return makeHttpReq<UploadResponseType>('POST', '/docs/web-link', { projectId, url })
}

export function renameDocument(docId: string, fileName: string) {
  return makeHttpReq<DocumentType>('PATCH', `/docs/${docId}`, { fileName })
}

export function deleteDocument(docId: string) {
  return makeHttpReq('DELETE', `/docs/${docId}`)
}

// The backend doesn't have these 3 endpoints yet (video 3:29:05 onwards).
// Each one should generate the report and save it on the document.
const reportEndpoints: Record<ReportType, string> = {
  summary: 'summary',
  studyGuide: 'study-guide',
  visualGraph: 'visual-graph',
}

export async function generateReport(docId: string, projectId: string, type: ReportType) {
  await makeHttpReq('POST', `/docs/${docId}/${reportEndpoints[type]}`, { projectId })
  return getDocument(docId)
}
