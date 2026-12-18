/**
 * Backend mock tipado (persistido en localStorage) que implementa el mismo
 * contrato que la API real. Se usa como transporte del cliente HTTP cuando no
 * hay VITE_API_URL, de modo que interceptores, JWT, errores y reintentos se
 * ejercitan exactamente igual que en producción.
 *
 * Importante para el multi-tenant: el mock también aplica autorización en
 * "servidor" (PUT /stations/:slug exige ser dueño o SUPER_ADMIN) y solo
 * acepta una allowlist de campos (themeConfig y sections).
 */
import { FONT_KEYS, type AuthSession, type FontKey, type JwtPayload, type SectionConfig, type SectionType, type Station, type ThemeConfig, type User, type UserRole } from '@/types/radio'
import { DEMO_USERS, SECTION_TYPES, seedStations, type DemoUserRecord } from '../../shared/seed-data'
import type { HttpTransport, TransportRequest, TransportResponse } from './http'
import { createMockJwt, decodeJwtPayload } from './jwt'

const DB_KEY = 'emisora.mock.db.v1'
const TOKEN_TTL_SECONDS = 60 * 60 * 8
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

interface MockDb {
  users: DemoUserRecord[]
  stations: Station[]
}

function seedDb(): MockDb {
  return {
    users: DEMO_USERS.map((user) => ({ ...user })),
    stations: seedStations(),
  }
}
/* -------------------------------------------------------------------------- */
/*  Persistencia                                                              */
/* -------------------------------------------------------------------------- */

let db: MockDb | null = null

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  } catch {
    return false
  }
}

function persist(): void {
  if (!db || !hasStorage()) return
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    // Sin cuota disponible: la base sigue viva en memoria durante la sesión.
  }
}

function getDb(): MockDb {
  if (db) return db
  if (hasStorage()) {
    try {
      const raw = window.localStorage.getItem(DB_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MockDb>
        if (Array.isArray(parsed.users) && parsed.users.length > 0 && Array.isArray(parsed.stations) && parsed.stations.length > 0) {
          db = { users: parsed.users, stations: parsed.stations }
          return db
        }
      }
    } catch {
      // Datos corruptos o de una versión anterior: se regeneran.
    }
  }
  db = seedDb()
  persist()
  return db
}

/** Restablece la base mock a su estado inicial (útil en desarrollo). */
export function resetMockDatabase(): void {
  db = seedDb()
  persist()
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toPublicUser(user: DemoUserRecord): User {
  return { id: user.id, name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl ?? null }
}

function jsonResponse(status: number, data: unknown, headers: Record<string, string> = {}): TransportResponse {
  return {
    status,
    headers: { 'content-type': 'application/json', ...headers },
    body: data === undefined ? '' : JSON.stringify(data),
  }
}

function errorResponse(status: number, code: string, message: string, details?: unknown, headers: Record<string, string> = {}): TransportResponse {
  return jsonResponse(status, { error: { code, message, details } }, headers)
}

function parseJsonBody<T>(body: string | undefined): T | null {
  if (!body) return null
  try {
    return JSON.parse(body) as T
  } catch {
    return null
  }
}

function abortError(): Error {
  return new DOMException('La solicitud fue cancelada.', 'AbortError')
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError())
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortError())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function unauthorizedReason(request: TransportRequest, database: MockDb): { user: DemoUserRecord } | TransportResponse {
  const header = Object.entries(request.headers).find(([key]) => key.toLowerCase() === 'authorization')?.[1]
  if (!header || !header.startsWith('Bearer ')) {
    return errorResponse(401, 'UNAUTHENTICATED', 'Debes iniciar sesión para realizar esta acción.')
  }
  const payload = decodeJwtPayload(header.slice('Bearer '.length).trim())
  if (!payload || payload.exp * 1000 <= Date.now()) {
    return errorResponse(401, 'TOKEN_EXPIRED', 'Tu sesión ha caducado. Vuelve a iniciar sesión.')
  }
  const user = database.users.find((candidate) => candidate.id === payload.sub)
  if (!user) {
    return errorResponse(401, 'UNAUTHENTICATED', 'La sesión ya no es válida.')
  }
  return { user }
}

/* -------------------------------------------------------------------------- */
/*  Validación de la allowlist del editor                                     */
/* -------------------------------------------------------------------------- */

const COLOR_FIELDS = ['primary', 'secondary', 'accent', 'background', 'surface', 'text', 'muted'] as const

function sanitizeTheme(input: unknown, base: ThemeConfig, errors: string[]): ThemeConfig {
  if (!isRecord(input)) {
    errors.push('themeConfig debe ser un objeto.')
    return base
  }
  const next: ThemeConfig = { ...base }

  for (const field of COLOR_FIELDS) {
    const value = input[field]
    if (value === undefined) continue
    if (typeof value !== 'string' || !HEX_COLOR.test(value.trim())) {
      errors.push(`themeConfig.${field} debe ser un color hexadecimal #rrggbb.`)
      continue
    }
    next[field] = value.trim().toLowerCase()
  }

  for (const field of ['headingFont', 'bodyFont'] as const) {
    const value = input[field]
    if (value === undefined) continue
    if (typeof value !== 'string' || !FONT_KEYS.includes(value as FontKey)) {
      errors.push(`themeConfig.${field} no es una tipografía disponible.`)
      continue
    }
    next[field] = value as FontKey
  }

  if (input.radius !== undefined) {
    if (typeof input.radius !== 'number' || !Number.isFinite(input.radius) || input.radius < 0 || input.radius > 32) {
      errors.push('themeConfig.radius debe ser un número entre 0 y 32.')
    } else {
      next.radius = Math.round(input.radius * 100) / 100
    }
  }

  if (input.heroOverlay !== undefined) {
    if (typeof input.heroOverlay !== 'number' || !Number.isFinite(input.heroOverlay) || input.heroOverlay < 0 || input.heroOverlay > 1) {
      errors.push('themeConfig.heroOverlay debe ser un número entre 0 y 1.')
    } else {
      next.heroOverlay = Math.round(input.heroOverlay * 100) / 100
    }
  }

  if (input.brandName !== undefined) {
    if (typeof input.brandName !== 'string' || input.brandName.trim().length < 1 || input.brandName.trim().length > 40) {
      errors.push('themeConfig.brandName debe tener entre 1 y 40 caracteres.')
    } else {
      next.brandName = input.brandName.trim()
    }
  }

  for (const field of ['logoUrl', 'heroImageUrl'] as const) {
    const value = input[field]
    if (value === undefined) continue
    if (value === null || value === '') {
      next[field] = null
      continue
    }
    if (typeof value !== 'string') {
      errors.push(`themeConfig.${field} debe ser una URL o null.`)
      continue
    }
    const trimmed = value.trim()
    const safe = /^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed) || trimmed.startsWith('/')
    if (!safe) {
      errors.push(`themeConfig.${field} debe comenzar con http(s)://, data:image/ o /.`)
      continue
    }
    next[field] = trimmed
  }

  return next
}

function sanitizeSections(input: unknown, errors: string[]): SectionConfig[] | null {
  if (!Array.isArray(input)) {
    errors.push('sections debe ser un arreglo de secciones.')
    return null
  }
  const seen = new Set<SectionType>()
  const sections: SectionConfig[] = []
  for (const item of input) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.visible !== 'boolean') {
      errors.push('Cada sección debe tener { id: string, visible: boolean }.')
      return null
    }
    if (!SECTION_TYPES.includes(item.id as SectionType)) {
      errors.push(`La sección "${item.id}" no existe.`)
      return null
    }
    if (seen.has(item.id as SectionType)) {
      errors.push(`La sección "${item.id}" está duplicada.`)
      return null
    }
    seen.add(item.id as SectionType)
    sections.push({ id: item.id as SectionType, visible: item.visible })
  }
  const missing = SECTION_TYPES.filter((type) => !seen.has(type))
  if (missing.length > 0) {
    errors.push(`Faltan secciones obligatorias: ${missing.join(', ')}.`)
    return null
  }
  return sections
}

/* -------------------------------------------------------------------------- */
/*  Transporte mock                                                           */
/* -------------------------------------------------------------------------- */

export const mockTransport: HttpTransport = async (request) => {
  // Latencia simulada para que los estados de carga sean realistas.
  await delay(140 + Math.random() * 220, request.signal)

  const database = getDb()
  const url = new URL(request.url, 'http://mock.local')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = request.method

  // POST /auth/login
  if (method === 'POST' && path === '/auth/login') {
    const body = parseJsonBody<{ email?: unknown; password?: unknown }>(request.body)
    if (!body || typeof body.email !== 'string' || typeof body.password !== 'string') {
      return errorResponse(422, 'VALIDATION_ERROR', 'Debes indicar correo y contraseña.')
    }
    const email = body.email.trim().toLowerCase()
    const user = database.users.find((candidate) => candidate.email.toLowerCase() === email)
    if (!user || user.password !== body.password) {
      return errorResponse(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.')
    }
    const now = Math.floor(Date.now() / 1000)
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role as UserRole,
      name: user.name,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    }
    const session: AuthSession = { token: createMockJwt(payload), user: toPublicUser(user) }
    return jsonResponse(200, session)
  }

  // GET /auth/me
  if (method === 'GET' && path === '/auth/me') {
    const auth = unauthorizedReason(request, database)
    if ('status' in auth) return auth
    return jsonResponse(200, toPublicUser(auth.user))
  }

  // GET /stations
  if (method === 'GET' && path === '/stations') {
    const list = database.stations.map((station) => structuredClone(station))
    list.sort((a, b) => a.name.localeCompare(b.name, 'es'))
    return jsonResponse(200, list)
  }

  // /stations/:slug
  const stationMatch = /^\/stations\/([^/]+)$/.exec(path)
  if (stationMatch) {
    const slug = decodeURIComponent(stationMatch[1]).toLowerCase()
    const station = database.stations.find((candidate) => candidate.slug === slug)
    if (!station) {
      return errorResponse(404, 'STATION_NOT_FOUND', 'La emisora solicitada no existe.')
    }

    if (method === 'GET') {
      return jsonResponse(200, structuredClone(station))
    }

    if (method === 'PUT' || method === 'PATCH') {
      const auth = unauthorizedReason(request, database)
      if ('status' in auth) return auth

      // Aislamiento multi-tenant del lado servidor: solo el dueño o SUPER_ADMIN.
      const canManage = auth.user.role === 'SUPER_ADMIN' || station.ownerId === auth.user.id
      if (!canManage) {
        return errorResponse(403, 'FORBIDDEN', 'No tienes permisos para administrar esta emisora.')
      }

      const body = parseJsonBody<Record<string, unknown>>(request.body)
      if (!body || !isRecord(body)) {
        return errorResponse(422, 'VALIDATION_ERROR', 'El cuerpo de la solicitud no es válido.')
      }

      const errors: string[] = []
      const nextTheme = body.themeConfig !== undefined ? sanitizeTheme(body.themeConfig, station.themeConfig, errors) : station.themeConfig
      const nextSections = body.sections !== undefined ? sanitizeSections(body.sections, errors) : station.sections

      if (errors.length > 0 || nextSections === null) {
        return errorResponse(422, 'VALIDATION_ERROR', 'Hay campos inválidos en la configuración de la emisora.', errors)
      }

      // Allowlist: cualquier otro campo (ownerId, slug, streamUrl�?�) se ignora.
      station.themeConfig = nextTheme
      station.sections = nextSections
      station.updatedAt = new Date().toISOString()
      persist()
      return jsonResponse(200, structuredClone(station))
    }

    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para este recurso.')
  }

  return errorResponse(404, 'NOT_FOUND', `No existe el recurso ${method} ${path}.`)
}
