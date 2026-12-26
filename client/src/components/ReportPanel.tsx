import { X } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useDocuments } from '../context/DocumentContext'
import type { DocumentType, ReportType } from '../types'
import { formatDocName } from '../utils/format'
import Markdown from './Markdown'
import Spinner from './Spinner'
import Tabs from './Tabs'

// the mind map library is big, so only load it when it's needed
const MindMap = lazy(() => import('./MindMap'))

const reports: Record<ReportType, { label: string; description: string }> = {
  summary: {
    label: 'Summary',
    description: 'Get the main points of this document in a short text.',
  },
  studyGuide: {
    label: 'Study guide',
    description: 'Turn this document into key concepts you can study.',
  },
  visualGraph: {
    label: 'Mind map',
    description: 'See how the ideas in this document connect.',
  },
}

const options = (Object.keys(reports) as ReportType[]).map((value) => ({
  value,
  label: reports[value].label,
}))

export default function ReportPanel({ document }: { document: DocumentType }) {
  const { generating, generateReport, closeDocument } = useDocuments()
  const [type, setType] = useState<ReportType>('summary')

  const content = document[type]
  const { label, description } = reports[type]
  const isGenerating = generating.includes(`${document._id}-${type}`)

  return (
    <aside
      aria-label="Document details"
      className="fixed inset-y-0 right-0 z-20 flex w-full max-w-xl flex-col bg-surface shadow-float xl:static xl:w-[42%] xl:max-w-2xl xl:shrink-0 xl:border-l xl:border-line xl:shadow-none"
    >
      <div className="flex h-14 shrink-0 items-center gap-3 pr-3 pl-5">
        <h2 title={document.fileName} className="min-w-0 flex-1 truncate">
          {formatDocName(document.fileName)}
        </h2>
        <button type="button" aria-label="Close" onClick={closeDocument} className="icon-btn">
          <X size={18} />
        </button>
      </div>

      <div className="px-5 pb-3">
        <Tabs label="Report" value={type} options={options} onChange={setType} />
      </div>

      {!content ? (
        <div className="grid min-h-0 flex-1 place-items-center px-8 text-center">
          <div>
            <h3 className="text-lg">No {label.toLowerCase()} yet</h3>
            <p className="mx-auto mt-1 max-w-xs text-muted">{description}</p>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => generateReport(document._id, type)}
              className="btn-primary mt-5"
            >
              {isGenerating && <Spinner size={16} />}
              {isGenerating ? 'Generating…' : `Generate ${label.toLowerCase()}`}
            </button>
          </div>
        </div>
      ) : type === 'visualGraph' ? (
        <Suspense
          fallback={
            <div className="grid flex-1 place-items-center">
              <Spinner />
            </div>
          }
        >
          <MindMap key={content} content={content} />
        </Suspense>
      ) : (
        <div key={type} className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-8">
          <Markdown content={content} />
        </div>
      )}
    </aside>
  )
}
