/**
 * Dominio de la plataforma multi-tenant de radio.
 * Todo el aislamiento entre emisoras se apoya en estos tipos:
 *  - `Station.slug` identifica el tenant en la URL pública y en la API.
 *  - `Station.ownerId` es la fuente de verdad para los guards de propiedad.
 *  - `ThemeConfig` es la única superficie que el editor no-code puede cambiar
 *    y se traduce a variables CSS en tiempo de ejecución.
 */

export type UserRole = 'SUPER_ADMIN' | 'USER'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  avatarUrl?: string | null
}

export type FontKey = 'inter' | 'dm-sans' | 'space-grotesk' | 'poppins' | 'playfair' | 'bebas'

export interface FontOption {
  key: FontKey
  label: string
  family: string
  stack: string
  category: 'sans' | 'display' | 'serif'
  weights: string
}

export const UI_FONT_FALLBACK = "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif"

export const FONT_OPTIONS: Record<FontKey, FontOption> = {
  inter: {
    key: 'inter',
    label: 'Inter',
    family: 'Inter',
    stack: `'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif`,
    category: 'sans',
    weights: '400–800',
  },
  'dm-sans': {
    key: 'dm-sans',
    label: 'DM Sans',
    family: 'DM Sans',
    stack: `'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif`,
    category: 'sans',
    weights: '400–700',
  },
  'space-grotesk': {
    key: 'space-grotesk',
    label: 'Space Grotesk',
    family: 'Space Grotesk',
    stack: `'Space Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif`,
    category: 'display',
    weights: '400–700',
  },
  poppins: {
    key: 'poppins',
    label: 'Poppins',
    family: 'Poppins',
    stack: `'Poppins', system-ui, -apple-system, 'Segoe UI', sans-serif`,
    category: 'sans',
    weights: '400–800',
  },
  playfair: {
    key: 'playfair',
    label: 'Playfair Display',
    family: 'Playfair Display',
    stack: `'Playfair Display', Georgia, 'Times New Roman', serif`,
    category: 'serif',
    weights: '500–800',
  },
  bebas: {
    key: 'bebas',
    label: 'Bebas Neue',
    family: 'Bebas Neue',
    stack: `'Bebas Neue', 'Arial Narrow', Impact, sans-serif`,
    category: 'display',
    weights: '400',
  },
}

export const FONT_KEYS = Object.keys(FONT_OPTIONS) as FontKey[]

/**
 * Configuración visual editable por la emisora. Todos los campos de color son
 * hexadecimales de 6 dígitos (#rrggbb) para poder validarlos y usarlos
 * directamente en inputs nativos de color y en variables CSS.
 */
export interface ThemeConfig {
  /** Color de acción principal (botones, enlaces, focos). */
  primary: string
  /** Color de apoyo (gradientes, etiquetas). */
  secondary: string
  /** Color de realce (detalles, visualizador). */
  accent: string
  /** Fondo general del sitio. */
  background: string
  /** Fondo de tarjetas y paneles. */
  surface: string
  /** Color de texto principal. */
  text: string
  /** Color de texto secundario. */
  muted: string
  /** Tipografía de títulos. */
  headingFont: FontKey
  /** Tipografía de cuerpo. */
  bodyFont: FontKey
  /** Radio de borde en píxeles (0–32). */
  radius: number
  /** Nombre de marca mostrado si no hay logo gráfico. */
  brandName: string
  /** URL del logotipo (opcional). */
  logoUrl: string | null
  /** Imagen de portada del hero (opcional). */
  heroImageUrl: string | null
  /** Oscurecimiento de la portada, de 0 a 1. */
  heroOverlay: number
}

export type SectionType = 'hero' | 'services' | 'bio' | 'schedule'

export interface SectionConfig {
  id: SectionType
  visible: boolean
}

export const SECTION_LABELS: Record<SectionType, string> = {
  hero: 'Portada',
  services: 'Servicios',
  bio: 'Biografía',
  schedule: 'Programación',
}

export const SECTION_DESCRIPTIONS: Record<SectionType, string> = {
  hero: 'Título, eslogan, indicador EN VIVO y llamada a escuchar.',
  services: 'Tarjetas con locución, DJ, periodismo y demás servicios.',
  bio: 'Historia, trayectoria e indicadores de la emisora.',
  schedule: 'Parrilla semanal con programas, horarios y locutores.',
}

export const DEFAULT_SECTIONS: SectionConfig[] = [
  { id: 'hero', visible: true },
  { id: 'services', visible: true },
  { id: 'bio', visible: true },
  { id: 'schedule', visible: true },
]

export type ServiceIcon =
  | 'mic'
  | 'headphones'
  | 'disc'
  | 'newspaper'
  | 'podcast'
  | 'calendar'
  | 'megaphone'
  | 'music'
  | 'radio'

export interface ServiceItem {
  id: string
  icon: ServiceIcon
  title: string
  description: string
}

export interface BioHighlight {
  label: string
  value: string
}

export interface BioContent {
  headline: string
  paragraphs: string[]
  highlights: BioHighlight[]
  imageUrl: string | null
}

export type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'

export interface WeekdayInfo {
  key: Weekday
  label: string
  short: string
}

export const WEEKDAYS: WeekdayInfo[] = [
  { key: 'monday', label: 'Lunes', short: 'Lun' },
  { key: 'tuesday', label: 'Martes', short: 'Mar' },
  { key: 'wednesday', label: 'Miércoles', short: 'Mié' },
  { key: 'thursday', label: 'Jueves', short: 'Jue' },
  { key: 'friday', label: 'Viernes', short: 'Vie' },
  { key: 'saturday', label: 'Sábado', short: 'Sáb' },
  { key: 'sunday', label: 'Domingo', short: 'Dom' },
]

export interface ScheduleItem {
  id: string
  day: Weekday
  /** Hora local de la emisora en formato HH:mm (24 h). */
  start: string
  /** Hora local de la emisora en formato HH:mm (24 h). */
  end: string
  show: string
  host: string
  description?: string
}

export interface Station {
  id: string
  slug: string
  name: string
  tagline: string
  ownerId: string
  /** URL del stream Icecast. */
  streamUrl: string
  /** Mountpoint del stream, p. ej. "/hermano". */
  mountpoint: string
  /** Endpoint status-json.xsl del servidor Icecast (opcional). */
  statusUrl?: string | null
  themeConfig: ThemeConfig
  sections: SectionConfig[]
  services: ServiceItem[]
  bio: BioContent
  schedule: ScheduleItem[]
  city?: string
  timezone?: string
  createdAt: string
  updatedAt: string
}

export interface TrackMetadata {
  title: string
  artist: string
  album?: string | null
  /** ISO 8601: momento en que empezó el tema. */
  startedAt: string
  listeners?: number | null
  isLive: boolean
  mountpoint: string
  source: 'icecast' | 'simulated'
}

export interface TrackHistoryItem extends TrackMetadata {
  id: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface AuthSession {
  token: string
  user: User
}

/** Únicos campos que el editor puede persistir (allowlist del backend). */
export interface StationUpdatePayload {
  themeConfig?: ThemeConfig
  sections?: SectionConfig[]
}

/** Paletas predefinidas para el editor no-code. */
export interface ThemePreset {
  id: string
  name: string
  swatch: string[]
  values: Pick<ThemeConfig, 'primary' | 'secondary' | 'accent' | 'background' | 'surface' | 'text' | 'muted'>
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'atardecer',
    name: 'Atardecer',
    swatch: ['#ff7a1f', '#ffc44d', '#ff4d6d', '#0d0a09'],
    values: {
      primary: '#ff7a1f',
      secondary: '#ffc44d',
      accent: '#ff4d6d',
      background: '#0d0a09',
      surface: '#1a1412',
      text: '#fdf6ef',
      muted: '#b9a99b',
    },
  },
  {
    id: 'oceano',
    name: 'Océano',
    swatch: ['#2dd4bf', '#7dd3fc', '#f472b6', '#04121a'],
    values: {
      primary: '#2dd4bf',
      secondary: '#7dd3fc',
      accent: '#f472b6',
      background: '#04121a',
      surface: '#0b2029',
      text: '#ecfeff',
      muted: '#8fb0ba',
    },
  },
  {
    id: 'violeta',
    name: 'Estudio violeta',
    swatch: ['#a78bfa', '#f0abfc', '#fbbf24', '#0b0912'],
    values: {
      primary: '#a78bfa',
      secondary: '#f0abfc',
      accent: '#fbbf24',
      background: '#0b0912',
      surface: '#171327',
      text: '#f5f3ff',
      muted: '#a5a0bb',
    },
  },
  {
    id: 'bosque',
    name: 'Bosque',
    swatch: ['#4ade80', '#a3e635', '#fb923c', '#07110c'],
    values: {
      primary: '#4ade80',
      secondary: '#a3e635',
      accent: '#fb923c',
      background: '#07110c',
      surface: '#0f1d15',
      text: '#f0fdf4',
      muted: '#93ad9c',
    },
  },
  {
    id: 'rojo',
    name: 'Rojo directo',
    swatch: ['#ef4444', '#f97316', '#facc15', '#0e0a0a'],
    values: {
      primary: '#ef4444',
      secondary: '#f97316',
      accent: '#facc15',
      background: '#0e0a0a',
      surface: '#1c1414',
      text: '#fef2f2',
      muted: '#b8a3a3',
    },
  },
]

export function cloneTheme(theme: ThemeConfig): ThemeConfig {
  return { ...theme }
}

export function cloneSections(sections: SectionConfig[]): SectionConfig[] {
  return sections.map((section) => ({ ...section }))
}

/** Temas base que replica `:root` en main.css (se usan para "restablecer"). */
export const BASE_THEME: ThemeConfig = {
  primary: '#f97316',
  secondary: '#fbbf24',
  accent: '#fb7185',
  background: '#0b0b0f',
  surface: '#15151d',
  text: '#f5f5f7',
  muted: '#9c9caa',
  headingFont: 'space-grotesk',
  bodyFont: 'inter',
  radius: 16,
  brandName: 'Emisora',
  logoUrl: null,
  heroImageUrl: null,
  heroOverlay: 0.62,
}

/** Payload que viaja dentro del JWT (compatible con el backend real). */
export interface JwtPayload {
  sub: string
  email: string
  role: UserRole
  name: string
  iat: number
  exp: number
}

/* ──────────────────────────────────────────────────────────────
   BIBLIOTECA MUSICAL MULTI-TENANT
   Cada estación tiene su propia biblioteca, playlist y tracks.
   Los archivos físicos se guardan en /media/station_<id>/...
────────────────────────────────────────────────────────────── */

export interface Track {
  id: string
  title: string
  artist: string
  album?: string | null
  duration: number          // segundos
  filePath: string          // ruta relativa: "station_<id>/archivo.mp3"
  mimeType: string
  size: number              // bytes
  uploadedAt: string        // ISO 8601
  stationId: string
}

export interface TrackUploadInput {
  title: string
  artist: string
  album?: string
  duration: number
  file: File                // manejado por el frontend via FormData
}

export interface TrackCreateInput {
  title: string
  artist: string
  album?: string | null
  duration: number
  filePath: string
  mimeType: string
  size: number
  stationId: string
}

export interface Playlist {
  id: string
  name: string
  stationId: string
  tracks: PlaylistTrack[]
  createdAt: string
  updatedAt: string
}

export interface PlaylistTrack {
  id: string
  playlistId: string
  trackId: string
  track: Track
  position: number          // orden en la playlist (0-based)
  scheduledAt?: string | null // ISO 8601 opcional para programación futura
}

export interface PlaylistTrackCreateInput {
  trackId: string
  position: number
  scheduledAt?: string | null
}

export interface PlaylistReorderInput {
  trackId: string
  newPosition: number
}

/** Respuesta paginada para listas de tracks */
export interface PaginatedTracks {
  items: Track[]
  total: number
  page: number
  pageSize: number
}

/** Filtros para búsqueda de tracks */
export interface TrackFilters {
  query?: string        // búsqueda por título/artista/álbum
  page?: number
  pageSize?: number
  sortBy?: 'title' | 'artist' | 'album' | 'duration' | 'uploadedAt'
  sortOrder?: 'asc' | 'desc'
}
