import { Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useProjects } from '../context/ProjectContext'
import type { ProjectType } from '../types'
import { formatDate } from '../utils/format'
import ConfirmModal from './ConfirmModal'
import Menu from './Menu'
import NameModal from './NameModal'

export default function ProjectCard({ project }: { project: ProjectType }) {
  const { renameProject, removeProject } = useProjects()
  const [modal, setModal] = useState<'rename' | 'delete' | null>(null)

  return (
    <li className="relative">
      <Link
        to={`/chats/${project._id}`}
        className="flex h-36 flex-col justify-between rounded-[20px] bg-surface p-5 shadow-card transition-transform duration-200 hover:scale-[1.015]"
      >
        <h2 className="line-clamp-2 pr-8 text-lg leading-snug [overflow-wrap:anywhere]">
          {project.title}
        </h2>
        <p className="text-sm text-muted">Created {formatDate(project.createdAt)}</p>
      </Link>

      <div className="absolute top-3.5 right-3">
        <Menu
          label={`Options for ${project.title}`}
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
          <Ellipsis size={18} />
        </Menu>
      </div>

      {modal === 'rename' && (
        <NameModal
          title="Rename project"
          label="Project name"
          defaultValue={project.title}
          buttonText="Save"
          onSave={(title) => renameProject(project._id, title)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'delete' && (
        <ConfirmModal
          title="Delete project?"
          message={`"${project.title}" will be deleted. You can't undo this.`}
          buttonText="Delete"
          onConfirm={() => removeProject(project._id)}
          onClose={() => setModal(null)}
        />
      )}
    </li>
  )
}
