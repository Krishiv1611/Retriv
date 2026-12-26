import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import * as api from '../api/projects'
import { getErrorMessage } from '../http/makeHttp'
import type { ProjectType } from '../types'

type ProjectContextType = {
  projects: ProjectType[]
  loading: boolean
  error: string
  fetchProjects: () => Promise<void>
  addProject: (title: string) => Promise<ProjectType>
  renameProject: (projectId: string, title: string) => Promise<void>
  removeProject: (projectId: string) => Promise<void>
}

const ProjectContext = createContext<ProjectContextType | null>(null)

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<ProjectType[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function fetchProjects() {
    return api
      .getProjects()
      .then((data) => {
        setProjects(data)
        setError('')
      })
      .catch((error) => setError(getErrorMessage(error)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchProjects()
  }, [])

  async function addProject(title: string) {
    const project = await api.createProject(title)
    setProjects((prev) => [project, ...prev])
    return project
  }

  async function renameProject(projectId: string, title: string) {
    const updated = await api.updateProject(projectId, title)
    setProjects((prev) => prev.map((p) => (p._id === projectId ? updated : p)))
  }

  async function removeProject(projectId: string) {
    await api.deleteProject(projectId)
    setProjects((prev) => prev.filter((p) => p._id !== projectId))
  }

  return (
    <ProjectContext.Provider
      value={{ projects, loading, error, fetchProjects, addProject, renameProject, removeProject }}
    >
      {children}
    </ProjectContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProjects() {
  const context = useContext(ProjectContext)
  if (!context) throw new Error('useProjects must be used inside ProjectProvider')
  return context
}
