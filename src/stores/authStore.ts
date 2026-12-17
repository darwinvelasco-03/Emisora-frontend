/**
 * Sesión JWT del usuario. El token se persiste en localStorage y se decodifica
 * solo para conocer `sub`, `role` y `exp`; la API (real o mock) siempre
 * revalida el token y la propiedad de la emisora.
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { AuthSession, LoginCredentials, Station, User } from '@/types/radio'
import { authApi } from '@/services/api'
import { ApiError } from '@/services/http'
import { decodeJwtPayload, isTokenExpired } from '@/services/jwt'

const TOKEN_KEY = 'emisora.auth.token'
const USER_KEY = 'emisora.auth.user'

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'error'

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // localStorage bloqueado (modo privado estricto): la sesión dura lo que la pestaña.
  }
}

function parseStoredUser(raw: string | null): User | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const { id, name, email, role, avatarUrl } = parsed as Record<string, unknown>
    if (typeof id !== 'string' || typeof name !== 'string' || typeof email !== 'string') return null
    if (role !== 'USER' && role !== 'SUPER_ADMIN') return null
    return { id, name, email, role, avatarUrl: typeof avatarUrl === 'string' ? avatarUrl : null }
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null)
  const user = ref<User | null>(null)
  const status = ref<AuthStatus>('idle')
  const error = ref<string | null>(null)
  let hydrated = false

  const isAuthenticated = computed(() => Boolean(token.value && user.value && !isTokenExpired(token.value)))
  const isSuperAdmin = computed(() => user.value?.role === 'SUPER_ADMIN')
  const initials = computed(() => {
    const source = user.value?.name?.trim() || user.value?.email || '?'
    return source
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('')
  })

  function persist(): void {
    writeStorage(TOKEN_KEY, token.value)
    writeStorage(USER_KEY, user.value ? JSON.stringify(user.value) : null)
  }

  function clearSession(): void {
    token.value = null
    user.value = null
    status.value = 'idle'
    persist()
  }

  /** Restaura token + usuario desde localStorage (idempotente). */
  function hydrate(): void {
    if (hydrated) return
    hydrated = true

    const storedToken = readStorage(TOKEN_KEY)
    if (!storedToken || isTokenExpired(storedToken)) {
      clearSession()
      return
    }
    const payload = decodeJwtPayload(storedToken)
    const storedUser = parseStoredUser(readStorage(USER_KEY))
    if (!payload || !storedUser || payload.sub !== storedUser.id) {
      clearSession()
      return
    }
    token.value = storedToken
    user.value = storedUser
    status.value = 'authenticated'
  }

  function setSession(session: AuthSession): void {
    token.value = session.token
    user.value = session.user
    status.value = 'authenticated'
    error.value = null
    persist()
  }

  async function login(credentials: LoginCredentials): Promise<User> {
    status.value = 'loading'
    error.value = null
    try {
      const session = await authApi.login({
        email: credentials.email.trim().toLowerCase(),
        password: credentials.password,
      })
      setSession(session)
      return session.user
    } catch (caught) {
      const apiError = ApiError.from(caught)
      error.value = apiError.message
      status.value = 'error'
      throw apiError
    }
  }

  async function fetchMe(): Promise<User> {
    if (!token.value) {
      throw new ApiError('No hay una sesión activa.', { status: 401, code: 'UNAUTHENTICATED' })
    }
    const me = await authApi.me()
    user.value = me
    status.value = 'authenticated'
    persist()
    return me
  }

  /**
   * Valida la sesión antes de entrar a rutas privadas:
   *  1. hidrata desde localStorage,
   *  2. descarta tokens caducados,
   *  3. si falta el usuario, lo pide a /auth/me.
   */
  async function ensureSession(): Promise<boolean> {
    hydrate()
    if (!token.value) {
      status.value = 'idle'
      return false
    }
    if (isTokenExpired(token.value)) {
      clearSession()
      return false
    }
    if (user.value) {
      status.value = 'authenticated'
      return true
    }
    status.value = 'loading'
    try {
      await fetchMe()
    } catch (caught) {
      if (ApiError.from(caught).status === 401) clearSession()
    }
    return Boolean(user.value && isAuthenticated.value)
  }

  /** Cierre de sesión local (lo usa el interceptor HTTP ante un 401). */
  function forceLogout(): void {
    clearSession()
  }

  function logout(): void {
    clearSession()
  }

  /** Única regla de propiedad del cliente: dueño de la emisora o SUPER_ADMIN. */
  function canManageStation(station: Pick<Station, 'ownerId'> | null | undefined): boolean {
    if (!user.value || !station || !isAuthenticated.value) return false
    return user.value.role === 'SUPER_ADMIN' || station.ownerId === user.value.id
  }

  return {
    token,
    user,
    status,
    error,
    isAuthenticated,
    isSuperAdmin,
    initials,
    hydrate,
    login,
    fetchMe,
    ensureSession,
    logout,
    forceLogout,
    canManageStation,
  }
})
