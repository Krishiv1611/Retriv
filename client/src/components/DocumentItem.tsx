import { Ellipsis, FileText, Globe, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useDocuments } from '../context/DocumentContext'
import type { DocumentType } from '../types'
import { formatDocName, isWebLink } from '../utils/format'
import ConfirmModal from './ConfirmModal'
import Menu from './Menu'
import NameModal from './NameModal'

type Props = { document: DocumentType; onOpen: () => void }

export default function DocumentItem({ document, onOpen }: Props) {
  const { openedDoc, openDocument, renameDocument, removeDocument } = useDocuments()
  const [modal, setModal] = useState<'rename' | 'delete' | null>(null)

  const isOpened = openedDoc?._id === document._id
  const Icon = isWebLink(document.fileName) ? Globe : FileText

  return (
    <li className={`flex items-center rounded-xl ${isOpened ? 'bg-hover' : 'hover:bg-hover'}`}>
      <button
        type="button"
        title={document.fileName}
        aria-current={isOpened}
        onClick={() => {
          openDocument(document._id)
          onOpen()
        }}
        className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl pl-3 text-left"
      >
        <Icon size={17} className="shrink-0 text-muted" />
        <span className="truncate">{formatDocName(document.fileName)}</span>
      </button>

      <Menu
        label={`Options for ${document.fileName}`}
        items={[
          { label: 'Rename', icon: <Pencil size={16} />, onClick: () => setModal('rename') },
          {
            label: 'Delete',
            icon: <Trash2 size={16} />,
            danger: true,
            onClick: () => setModal('delete'),
          },
        ]}
      >
        <Ellipsis size={17} />
      </Menu>

      {modal === 'rename' && (
        <NameModal
          title="Rename document"
          label="Document name"
          defaultValue={document.fileName}
          buttonText="Save"
          onSave={(name) => renameDocument(document._id, name)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'delete' && (
        <ConfirmModal
          title="Delete document?"
          message={`"${document.fileName}" will be deleted, and answers will no longer use it. You can't undo this.`}
          buttonText="Delete"
          onConfirm={() => removeDocument(document._id)}
          onClose={() => setModal(null)}
        />
      )}
    </li>
  )
}
