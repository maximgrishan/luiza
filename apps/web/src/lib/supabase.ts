export type AuthSession = {
  access_token: string
  refresh_token: string
  expires_at?: number
  user: {
    id: string
    email?: string | null
  }
}

const STORAGE_KEY = 'luiza-auth'

type Listener = (session: AuthSession | null) => void

const listeners = new Set<Listener>()

export const readSession = (): AuthSession | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return null
    }
    const session = JSON.parse(raw) as AuthSession
    if (!session?.access_token || !session?.refresh_token || !session.user?.id) {
      return null
    }
    return session
  } catch {
    return null
  }
}

export const writeSession = (session: AuthSession | null) => {
  if (session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } else {
    localStorage.removeItem(STORAGE_KEY)
  }
  listeners.forEach((listener) => listener(session))
}

export const subscribeSession = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
