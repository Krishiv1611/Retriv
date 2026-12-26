import { makeHttpReq } from '../http/makeHttp'
import type { ProjectType } from '../types'

export function getProjects() {
  return makeHttpReq<ProjectType[]>('GET', '/projects')
}

export function createProject(title: string) {
  return makeHttpReq<ProjectType>('POST', '/projects', { title })
}

export function updateProject(projectId: string, title: string) {
  return makeHttpReq<ProjectType>('PATCH', `/projects/${projectId}`, { title })
}

export function deleteProject(projectId: string) {
  return makeHttpReq('DELETE', `/projects/${projectId}`)
}
