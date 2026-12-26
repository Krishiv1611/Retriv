import { createBrowserRouter, redirect } from 'react-router-dom'
import AuthLayout from '../layouts/AuthLayout.tsx'
import MainLayout from '../layouts/MainLayout.tsx'
import ChatPage from '../pages/ChatPage.tsx'
import LoginPage from '../pages/LoginPage.tsx'
import ProjectPage from '../pages/ProjectPage.tsx'

export const router = createBrowserRouter([
  {
    Component: AuthLayout,
    children: [{ path: '/login', Component: LoginPage }],
  },
  {
    Component: MainLayout,
    children: [
      { path: '/', Component: ProjectPage },
      { path: '/chats/:projectId', Component: ChatPage },
    ],
  },
  {
    path: '*',
    loader: () => redirect('/'),
  },
])
