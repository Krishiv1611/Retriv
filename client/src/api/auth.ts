import { apiUrl, makeHttpReq } from '../http/makeHttp'
import type { UserType } from '../types'

export const googleLoginUrl = `${apiUrl}/auth/google`

export function getMe() {
  return makeHttpReq<UserType>('GET', '/auth/me')
}

export function updateMe(name: string) {
  return makeHttpReq<UserType>('PATCH', '/auth/me', { name })
}

export function logoutUser() {
  return makeHttpReq('GET', '/auth/logout')
}
