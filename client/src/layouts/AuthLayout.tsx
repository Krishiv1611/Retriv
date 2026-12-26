import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

// pages for logged out users
export default function AuthLayout() {
  const { user } = useAuth()

  if (user) return <Navigate to="/" replace />

  return <Outlet />
}
