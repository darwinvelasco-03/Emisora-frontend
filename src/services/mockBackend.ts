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
import { DEFAULT_SECTIONS, FONT_KEYS, SECTION_LABELS, type AuthSession, type FontKey, type JwtPayload, type SectionConfig, type SectionType, type Station, type ThemeConfig, type User, type UserRole } from '@/types/radio'
import type { HttpTransport, TransportRequest, TransportResponse } from './http'
import { createMockJwt, decodeJwtPayload } from './jwt'

const DB_KEY = 'emisora.mock.db.v1'
const TOKEN_TTL_SECONDS = 60 * 60 * 8
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const SECTION_TYPES = Object.keys(SECTION_LABELS) as SectionType[]

interface MockUserRecord extends User {
  password: string
}

interface MockDb {
  users: MockUserRecord[]
  stations: Station[]
}

/* -------------------------------------------------------------------------- */
/*  Seed de datos demo                                                        */
/* -------------------------------------------------------------------------- */

const SEED_USERS: MockUserRecord[] = [
  { id: 'usr_mateo', name: 'Mateo Rivas', email: 'mateo@hermano.fm', role: 'USER', password: 'demo1234', avatarUrl: null },
  { id: 'usr_valeria', name: 'Valeria Núñez', email: 'valeria@darwin.radio', role: 'USER', password: 'demo1234', avatarUrl: null },
  { id: 'usr_admin', name: 'Admin Global', email: 'admin@emisoras.app', role: 'SUPER_ADMIN', password: 'admin1234', avatarUrl: null },
]

const HERMANO_THEME: ThemeConfig = {
  primary: '#ff7a1f',
  secondary: '#ffc44d',
  accent: '#ff4d6d',
  background: '#0d0a09',
  surface: '#1a1412',
  text: '#fdf6ef',
  muted: '#b9a99b',
  headingFont: 'bebas',
  bodyFont: 'dm-sans',
  radius: 18,
  brandName: 'Hermano FM',
  logoUrl: null,
  heroImageUrl:
    'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=1800&q=80',
  heroOverlay: 0.68,
}

const DARWIN_THEME: ThemeConfig = {
  primary: '#2dd4bf',
  secondary: '#7dd3fc',
  accent: '#f472b6',
  background: '#04121a',
  surface: '#0b2029',
  text: '#ecfeff',
  muted: '#8fb0ba',
  headingFont: 'space-grotesk',
  bodyFont: 'inter',
  radius: 8,
  brandName: 'Darwin Radio',
  logoUrl: null,
  heroImageUrl:
    'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?auto=format&fit=crop&w=1800&q=80',
  heroOverlay: 0.6,
}

function seedStations(): Station[] {
  return [
    {
      id: 'stn_hermano',
      slug: 'hermano',
      name: 'Hermano FM',
      tagline: 'La radio que suena a casa. Música, voz y comunidad las 24 horas.',
      ownerId: 'usr_mateo',
      // Stream público de demostración (SomaFM). Sustituir por el Icecast propio.
      streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
      mountpoint: '/hermano',
      statusUrl: null,
      themeConfig: { ...HERMANO_THEME },
      sections: DEFAULT_SECTIONS.map((section) => ({ ...section })),
      city: 'Rosario, Argentina',
      timezone: 'America/Argentina/Buenos_Aires',
      createdAt: '2024-03-12T14:00:00.000Z',
      updatedAt: '2024-03-12T14:00:00.000Z',
      services: [
        {
          id: 'svc_h1',
          icon: 'mic',
          title: 'Locución comercial',
          description: 'Spots, jingles y cuñas grabadas con la calidez de nuestras voces para tu marca.',
        },
        {
          id: 'svc_h2',
          icon: 'disc',
          title: 'DJ y sesiones en vivo',
          description: 'Sets para eventos, fiestas patronales y transmisiones especiales desde el estudio.',
        },
        {
          id: 'svc_h3',
          icon: 'newspaper',
          title: 'Periodismo y móviles',
          description: 'Cobertura local con móviles en vivo, entrevistas y agenda comunitaria.',
        },
        {
          id: 'svc_h4',
          icon: 'podcast',
          title: 'Producción de podcast',
          description: 'Grabamos, editamos y publicamos tu podcast con estándares de radio profesional.',
        },
        {
          id: 'svc_h5',
          icon: 'calendar',
          title: 'Cobertura de eventos',
          description: 'Unidad móvil para ferias, deportes y celebraciones de la ciudad.',
        },
        {
          id: 'svc_h6',
          icon: 'headphones',
          title: 'Musicalización',
          description: 'Programación musical a medida para comercios, gimnasios y oficinas.',
        },
      ],
      bio: {
        headline: 'Voces que acompañan desde 2009',
        paragraphs: [
          'Hermano FM nació en un garaje de Rosario con un micrófono prestado y las ganas de hacer una radio distinta: cercana, luminosa y con la música como idioma común. Hoy llega a toda la región por streaming y sigue sonando como el primer día, en familia.',
          'Nuestro equipo reúne locutores, productores y periodistas que creen en el poder de la palabra. Cada programa se arma a pulso, con la comunidad como protagonista y una playlist que mezcla clásicos inolvidables con artistas emergentes.',
        ],
        highlights: [
          { label: 'Años al aire', value: '15' },
          { label: 'Oyentes diarios', value: '42 mil' },
          { label: 'Programas propios', value: '18' },
        ],
        imageUrl:
          'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1200&q=80',
      },
      schedule: [
        { id: 'sch_h1', day: 'monday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos', description: 'Música, clima y las noticias que importan para arrancar la semana.' },
        { id: 'sch_h2', day: 'monday', start: '12:00', end: '14:00', show: 'Mediodía en casa', host: 'Joaquín Pardo', description: 'Clásicos y pedidos de la audiencia para acompañar el almuerzo.' },
        { id: 'sch_h3', day: 'monday', start: '18:00', end: '21:00', show: 'Ruta 66', host: 'Sofi Aguirre', description: 'Rock de ayer y hoy, con agenda de recitales y nuevos talentos.' },
        { id: 'sch_h4', day: 'tuesday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h5', day: 'tuesday', start: '16:00', end: '18:00', show: 'La sobremesa', host: 'Cami Duarte', description: 'Charla, humor y entrevistas en profundidad.' },
        { id: 'sch_h6', day: 'tuesday', start: '21:00', end: '23:00', show: 'Nocturno Indie', host: 'Sofi Aguirre', description: 'Lo mejor del indie nacional e internacional.' },
        { id: 'sch_h7', day: 'wednesday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h8', day: 'wednesday', start: '12:00', end: '14:00', show: 'Mediodía en casa', host: 'Joaquín Pardo' },
        { id: 'sch_h9', day: 'wednesday', start: '18:00', end: '21:00', show: 'Ruta 66', host: 'Sofi Aguirre' },
        { id: 'sch_h10', day: 'thursday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h11', day: 'thursday', start: '16:00', end: '18:00', show: 'La sobremesa', host: 'Cami Duarte' },
        { id: 'sch_h12', day: 'thursday', start: '21:00', end: '23:00', show: 'Nocturno Indie', host: 'Sofi Aguirre' },
        { id: 'sch_h13', day: 'friday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h14', day: 'friday', start: '18:00', end: '22:00', show: 'Viernes de barrio', host: 'Joaquín Pardo y Sofi Aguirre', description: 'Transmisión especial con público en vivo desde la plaza.' },
        { id: 'sch_h15', day: 'saturday', start: '10:00', end: '13:00', show: 'Sábado de mercado', host: 'Cami Duarte', description: 'La ciudad, sus ferias y su gente.' },
        { id: 'sch_h16', day: 'saturday', start: '20:00', end: '23:00', show: 'Karaoke radial', host: 'Maleja Ríos', description: 'Cantá con nosotros: llamadas en vivo y ranking de oyentes.' },
        { id: 'sch_h17', day: 'sunday', start: '09:00', end: '12:00', show: 'Desayuno lento', host: 'Joaquín Pardo', description: 'Acústicos y café para un domingo sin apuro.' },
        { id: 'sch_h18', day: 'sunday', start: '17:00', end: '20:00', show: 'Domingo de vinilos', host: 'Sofi Aguirre', description: 'Una hora, un disco: escuchamos obras completas.' },
      ],
    },
    {
      id: 'stn_darwin',
      slug: 'darwin',
      name: 'Darwin Radio',
      tagline: 'Ciencia, cultura y sonido en evolución. Una señal para mentes curiosas.',
      ownerId: 'usr_valeria',
      // Stream público de demostración (SomaFM). Sustituir por el Icecast propio.
      streamUrl: 'https://ice1.somafm.com/defcon-128-mp3',
      mountpoint: '/darwin',
      statusUrl: null,
      themeConfig: { ...DARWIN_THEME },
      sections: DEFAULT_SECTIONS.map((section) => ({ ...section })),
      city: 'Valparaíso, Chile',
      timezone: 'America/Santiago',
      createdAt: '2024-08-01T11:30:00.000Z',
      updatedAt: '2024-08-01T11:30:00.000Z',
      services: [
        {
          id: 'svc_d1',
          icon: 'radio',
          title: 'Divulgación científica',
          description: 'Programas semanales con investigadores, charlas abiertas y cápsulas de ciencia cotidiana.',
        },
        {
          id: 'svc_d2',
          icon: 'podcast',
          title: 'Podcast narrativo',
          description: 'Series documentales sonoras con guion, diseño de sonido y voz profesional.',
        },
        {
          id: 'svc_d3',
          icon: 'disc',
          title: 'DJ sets y electrónica',
          description: 'Sesiones en vivo de techno, ambient y experimentación para clubes y museos.',
        },
        {
          id: 'svc_d4',
          icon: 'newspaper',
          title: 'Entrevistas y periodismo',
          description: 'Cobertura cultural con enfoque crítico y mirada de futuro.',
        },
        {
          id: 'svc_d5',
          icon: 'megaphone',
          title: 'Talleres y charlas',
          description: 'Formación en radio, podcast y narrativa sonora para escuelas y colectivos.',
        },
        {
          id: 'svc_d6',
          icon: 'headphones',
          title: 'Curaduría sonora',
          description: 'Identidad sonora y playlists para espacios culturales y proyectos educativos.',
        },
      ],
      bio: {
        headline: 'Un laboratorio sonoro desde 2018',
        paragraphs: [
          'Darwin Radio empezó como un experimento universitario en Valparaíso: una señal dedicada a explicar el mundo con rigor y curiosidad. Con los años se convirtió en un laboratorio donde la ciencia, el arte sonoro y la cultura pop se encuentran sin solemnidad.',
          'Trabajamos con investigadores, músicos y estudiantes para traducir ideas complejas en experiencias auditivas memorables. Cada temporada estrena series documentales y abre el micrófono a quienes casi nunca tienen voz en los grandes medios.',
        ],
        highlights: [
          { label: 'Temporadas emitidas', value: '12' },
          { label: 'Países que nos escuchan', value: '27' },
          { label: 'Horas de archivo', value: '3.400' },
        ],
        imageUrl:
          'https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1200&q=80',
      },
      schedule: [
        { id: 'sch_d1', day: 'monday', start: '08:00', end: '10:00', show: 'Café con neuronas', host: 'Dra. Inés Salas', description: 'Divulgación científica para empezar la semana con preguntas nuevas.' },
        { id: 'sch_d2', day: 'monday', start: '18:00', end: '20:00', show: 'Bitácora Darwin', host: 'Tomás Arce', description: 'Expediciones, naturaleza y crisis climática.' },
        { id: 'sch_d3', day: 'tuesday', start: '08:00', end: '10:00', show: 'Café con neuronas', host: 'Dra. Inés Salas' },
        { id: 'sch_d4', day: 'tuesday', start: '19:00', end: '21:00', show: 'Frecuencia Futuro', host: 'Nina Cordero', description: 'Tecnología, inteligencia artificial y sociedad.' },
        { id: 'sch_d5', day: 'wednesday', start: '11:00', end: '13:00', show: 'Laboratorio sonoro', host: 'Bruno Vidal', description: 'Música concreta, field recordings y experimentación.' },
        { id: 'sch_d6', day: 'wednesday', start: '21:00', end: '23:00', show: 'Modo Nocturno', host: 'Nina Cordero', description: 'Ambient y electrónica para la madrugada.' },
        { id: 'sch_d7', day: 'thursday', start: '08:00', end: '10:00', show: 'Café con neuronas', host: 'Dra. Inés Salas' },
        { id: 'sch_d8', day: 'thursday', start: '18:00', end: '20:00', show: 'Bitácora Darwin', host: 'Tomás Arce' },
        { id: 'sch_d9', day: 'friday', start: '17:00', end: '20:00', show: 'Sesión Defcon', host: 'Bruno Vidal', description: 'DJ set de electrónica experimental transmitido en directo.' },
        { id: 'sch_d10', day: 'saturday', start: '11:00', end: '14:00', show: 'Taller de ondas', host: 'Dra. Inés Salas', description: 'Radio abierta con experimentos en vivo.' },
        { id: 'sch_d11', day: 'saturday', start: '22:00', end: '01:00', show: 'Club Darwin', host: 'Bruno Vidal', description: 'Sesión de club que cruza la medianoche.' },
        { id: 'sch_d12', day: 'sunday', start: '10:00', end: '13:00', show: 'Documental sonoro', host: 'Tomás Arce', description: 'Series completas para escuchar con auriculares.' },
        { id: 'sch_d13', day: 'sunday', start: '19:00', end: '21:00', show: 'Cartas al futuro', host: 'Nina Cordero', description: 'Voces jóvenes imaginan el mañana.' },
      ],
    },
  ]
}

function seedDb(): MockDb {
  return {
    users: SEED_USERS.map((user) => ({ ...user })),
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

function toPublicUser(user: MockUserRecord): User {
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

function unauthorizedReason(request: TransportRequest, database: MockDb): { user: MockUserRecord } | TransportResponse {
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

      // Allowlist: cualquier otro campo (ownerId, slug, streamUrl…) se ignora.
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
