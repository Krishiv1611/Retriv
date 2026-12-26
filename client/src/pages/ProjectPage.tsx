import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ErrorState from '../components/ErrorState'
import Logo from '../components/Logo'
import NameModal from '../components/NameModal'
import ProjectCard from '../components/ProjectCard'
import Spinner from '../components/Spinner'
import UserMenu from '../components/UserMenu'
import { useProjects } from '../context/ProjectContext'

export default function ProjectPage() {
  const { projects, loading, error, fetchProjects, addProject } = useProjects()
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()

  async function handleCreate(title: string) {
    const project = await addProject(title)
    navigate(`/chats/${project._id}`)
  }

  return (
    <>
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
        <div className="flex items-center gap-2.5 text-lg font-semibold">
          <Logo />
          Retriv
        </div>
        <UserMenu />
      </header>

      <main className="mx-auto max-w-5xl px-5 pt-8 pb-20">
        <div className="mb-7 flex items-center justify-between gap-4">
          <h1 className="text-[34px] leading-tight">Projects</h1>
          {projects.length > 0 && (
            <button type="button" onClick={() => setCreating(true)} className="btn-primary">
              <Plus size={18} />
              New project
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid place-items-center py-24">
            <Spinner />
          </div>
        ) : error ? (
          <ErrorState title="Couldn't load your projects" message={error} onRetry={fetchProjects} />
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center rounded-[28px] bg-surface px-6 py-20 text-center shadow-card">
            <h2 className="text-xl">Create your first project</h2>
            <p className="mt-1.5 max-w-sm text-muted">
              A project keeps related documents and their chat together.
            </p>
            <button type="button" onClick={() => setCreating(true)} className="btn-primary mt-6">
              New project
            </button>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard key={project._id} project={project} />
            ))}
          </ul>
        )}
      </main>

      {creating && (
        <NameModal
          title="New project"
          label="Project name"
          placeholder="Machine learning notes"
          buttonText="Create"
          onSave={handleCreate}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  )
}
