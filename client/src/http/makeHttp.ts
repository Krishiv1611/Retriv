export const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

type HttpVerbType = 'GET' | 'POST' | 'PATCH' | 'DELETE'

export class HttpError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function getResponseError(response: Response) {
  const body = await response.json().catch(() => null)
  const fallback =
    response.status === 404
      ? "This isn't available on the server yet."
      : 'Something went wrong on the server. Try again.'

  return new HttpError(body?.message || fallback, response.status)
}

export async function makeHttpReq<T>(
  verb: HttpVerbType,
  endpoint: string,
  input?: unknown,
): Promise<T> {
  const isFormData = input instanceof FormData
  const headers: Record<string, string> = {}

  // the browser sets the Content-Type by itself for FormData
  if (input && !isFormData) {
    headers['Content-Type'] = 'application/json'
  }

  let response: Response
  try {
    response = await fetch(`${apiUrl}${endpoint}`, {
      method: verb,
      headers,
      credentials: 'include', // sends the session cookie
      body: isFormData ? input : input ? JSON.stringify(input) : undefined,
    })
  } catch {
    throw new HttpError("Can't reach the server. Check that it's running.", 0)
  }

  if (!response.ok) {
    throw await getResponseError(response)
  }

  return response.json()
}

export function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}
