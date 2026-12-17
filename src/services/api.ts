/**
 * Endpoints tipados de la plataforma. El cliente decide en tiempo de ejecución
 * entre la API real (VITE_API_URL) y el backend mock local; el resto de la app
 * solo consume estas funciones.
 */
import type { AuthSession, LoginCredentials, Station, StationUpdatePayload, User } from '@/types/radio'
import { configureHttp, fetchTransport, http } from './http'
import { mockTransport } from './mockBackend'

const remoteBaseUrl = (import.meta.env.VITE_API_URL ?? '').trim()

configureHttp({
  baseUrl: remoteBaseUrl,
  transport: remoteBaseUrl ? fetchTransport : mockTransport,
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
