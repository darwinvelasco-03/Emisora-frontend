/**
 * Endpoints tipados de la plataforma. El cliente decide en tiempo de ejecución
 * entre la API real (VITE_API_URL) y el backend mock local; el resto de la app
 * solo consume estas funciones.
 *
 * La decisión de mock vs real se evalúa EN CADA REQUEST mediante un resolver,
 * para que cambios en VITE_API_URL (o recargas de Vite) se respeten sin reiniciar.
 */
import type { AuthSession, LoginCredentials, Station, StationUpdatePayload, User } from '@/types/radio'
import { configureHttp, http, setUseMockResolver } from './http'

// Lazy getters para evitar ciclos de importación
let authStoreGetter: (() => Promise<any>) | null = null

function getAuthStore() {
  if (!authStoreGetter) {
    authStoreGetter = () => import('@/stores/authStore').then(m => m.useAuthStore())
  }
  return authStoreGetter()
}

configureHttp({
  baseUrl: import.meta.env.VITE_API_URL ?? '',
  getToken: async () => {
    try {
      const store = await getAuthStore()
      return store.token
    } catch {
      return null
    }
  },
  onUnauthorized: async () => {
    try {
      const store = await getAuthStore()
      store.forceLogout()
    } catch {
      // ignore
    }
  },
})

// Resolver dinámico: usa mock si NO hay VITE_API_URL (vacío o solo espacios)
setUseMockResolver(() => {
  const url = (import.meta.env.VITE_API_URL ?? '').trim()
  return url === ''
})

export const authApi = {
  /** POST /auth/login — no envía el token previo (auth: false). */
  login: (credentials: LoginCredentials) => http.post<AuthSession>('/auth/login', credentials, { auth: false }),
  /** GET /auth/me — valida la sesión activa y devuelve el usuario. */
  me: () => http.get<User>('/auth/me'),
}

export const stationsApi = {
  /** GET /stations — catálogo público de emisoras. */
  list: () => http.get<Station[]>('/stations'),
  /** GET /stations/:slug — datos públicos de una emisora. */
  getBySlug: (slug: string) => http.get<Station>(`/stations/${encodeURIComponent(slug)}`),
  /** PUT /stations/:slug — solo dueño o SUPER_ADMIN (lo valida el servidor). */
  update: (slug: string, payload: StationUpdatePayload) =>
    http.put<Station>(`/stations/${encodeURIComponent(slug)}`, payload),
}
