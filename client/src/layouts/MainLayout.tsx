import { Navigate, Outlet } from 'react-router-dom'
import ErrorState from '../components/ErrorState'
import Spinner from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { ProjectProvider } from '../context/ProjectContext'

// pages for logged in users
export default function MainLayout() {
  const { user, status } = useAuth()

  if (status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    )
  }

  if (status === 'offline') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <ErrorState
          title="Can't reach the server"
          message="Check that the backend is running, then try again."
          onRetry={() => window.location.reload()}
        />
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  return (
    <ProjectProvider>
      <Outlet />
    </ProjectProvider>
  )
}
