import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getMe, logoutUser, updateMe } from '../api/auth'
import { HttpError } from '../http/makeHttp'
import type { UserType } from '../types'

type AuthContextType = {
  user: UserType | null
  status: 'loading' | 'ready' | 'offline'
  updateName: (name: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserType | null>(null)
  const [status, setStatus] = useState<AuthContextType['status']>('loading')

  useEffect(() => {
    getMe()
      .then((data) => {
        setUser(data)
        setStatus('ready')
      })
      .catch((error) => {
        // 401 only means nobody is logged in
        const isLoggedOut = error instanceof HttpError && error.status === 401
        setStatus(isLoggedOut ? 'ready' : 'offline')
      })
  }, [])

  async function updateName(name: string) {
    setUser(await updateMe(name))
  }

  async function logout() {
    await logoutUser()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, status, updateName, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
