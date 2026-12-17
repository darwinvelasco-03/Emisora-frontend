/**
 * Polling reutilizable de metadatos de Icecast por mountpoint.
 *
 *  - Consulta `status-json.xsl` del servidor Icecast y localiza la fuente cuyo
 *    `listenurl` coincide con el mountpoint de la emisora.
 *  - Detecta cambios de tema para construir un historial local (Icecast no
 *    expone histórico) con límite configurable.
 *  - Si no hay `statusUrl`, Icecast falla y `simulate` está activo, genera
 *    metadatos simulados tipados para que la UI siga siendo demostrable.
 *  - Mantiene caché por mountpoint: al cambiar de emisora se rehidrata su
 *    historial y se reinicia el intervalo.
 *  - Limpia SIEMPRE el intervalo, el AbortController en vuelo y los listeners
 *    al desmontarse el componente (onScopeDispose) o al llamar a `stop()`.
 */
import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import type { TrackHistoryItem, TrackMetadata } from '@/types/radio'

export type IcecastMode = 'icecast' | 'simulated'

export interface UseIcecastOptions {
  /** Endpoint status-json.xsl (reactivo). Sin él se usa el modo simulado. */
  statusUrl?: MaybeRefOrGetter<string | null | undefined>
  /** Intervalo de polling en ms (mínimo 2000). Por defecto 10000. */
  intervalMs?: number
  /** Temas máximos en el historial. Por defecto 8. */
  historyLimit?: number
  /** Permite metadatos simulados si no hay statusUrl o Icecast falla. Por defecto true. */
  simulate?: boolean
  /** Activa/detiene el polling automático. Por defecto true. */
  autoStart?: boolean
  /** Duración de cada "tema" en el modo simulado (mínimo 12000 ms). */
  simulatedTrackDurationMs?: number
  /** Temas anteriores que se rellenan al inicio en modo simulado. Por defecto 3. */
  initialHistory?: number
}

export interface UseIcecastReturn {
  metadata: Ref<TrackMetadata | null>
  history: Ref<TrackHistoryItem[]>
  listeners: Ref<number | null>
  isLive: Ref<boolean>
  isLoading: Ref<boolean>
  error: Ref<string | null>
  mode: Ref<IcecastMode | null>
  lastUpdatedAt: Ref<number | null>
  /** Consulta Icecast (o simula) inmediatamente. */
  refresh: () => Promise<void>
  /** Inicia el polling automático. */
  start: () => void
  /** Detiene el polling y cancela cualquier solicitud en vuelo. */
  stop: () => void
}

interface SimulatedTrack {
  artist: string
  title: string
  album?: string
}

interface ParsedSource {
  artist: string
  title: string
  album?: string | null
  listeners: number | null
  isLive: boolean
  /** Solo en modo simulado: inicio real del "tema" para que el reloj sea creíble. */
  startedAt?: string
}

const SIMULATED_PLAYLISTS: Record<string, SimulatedTrack[]> = {
  '/hermano': [
    { artist: 'Soledad Campos', title: 'Ventana al sur', album: 'Ventana al sur' },
    { artist: 'Los Espías del Río', title: 'Luces de neón', album: 'Ciudad dormida' },
    { artist: 'La Banda del Puerto', title: 'Calle de los faroles', album: 'Marea baja' },
    { artist: 'Mateo & Las Horas', title: 'Café de las siete', album: 'Rutinas' },
    { artist: 'Dúo Frontera', title: 'Volver a casa', album: 'Canciones de ruta' },
    { artist: 'Clara Bermúdez', title: 'Domingo lento', album: 'Vinilos' },
    { artist: 'El Tren de Medianoche', title: 'Ruta 66', album: 'Kilómetro cero' },
    { artist: 'Nico Salgado', title: 'Barrio de siempre', album: 'Fotos viejas' },
  ],
  '/darwin': [
    { artist: 'Cuerdas Cuánticas', title: 'Deriva experimental', album: 'Laboratorio sonoro' },
    { artist: 'Bruno Vidal', title: 'Sesión Defcon (Live Set)', album: 'Sesiones Darwin' },
    { artist: 'Aurora Boreal', title: 'Campo magnético', album: 'Polar' },
    { artist: 'Tomás Arce', title: 'Bitácora: glaciares', album: 'Documental sonoro' },
    { artist: 'Inés Salas & Los Axones', title: 'Café con neuronas', album: 'Sinapsis' },
    { artist: 'Oscilador 404', title: 'Ruido blanco', album: 'Señales' },
    { artist: 'Nina Cordero', title: 'Frecuencia Futura', album: 'Frecuencia Futura' },
    { artist: 'Club Darwin', title: 'Medianoche en el puerto', album: 'Club Darwin' },
  ],
}

const GENERIC_PLAYLIST: SimulatedTrack[] = [
  { artist: 'Radio Abierta', title: 'Señal de prueba', album: 'Demo' },
  { artist: 'Estudio 3', title: 'Ondas del aire', album: 'Demo' },
  { artist: 'La Consola', title: 'Frecuencia modulada', album: 'Demo' },
  { artist: 'Vector Sonoro', title: 'Transmisión en vivo', album: 'Demo' },
]

function normalizeMount(value: string | null | undefined): string {
  const raw = (value ?? '').trim().toLowerCase()
  if (!raw) return '/'
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash
}

function hashString(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  return hash
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function splitIcecastTitle(raw: string): { artist: string; title: string } {
  if (!raw) return { artist: '', title: '' }
  for (const separator of [' - ', ' – ', ' — ']) {
    const index = raw.indexOf(separator)
    if (index > 0) {
      const artist = raw.slice(0, index).trim()
      const title = raw.slice(index + separator.length).trim()
      if (title) return { artist, title }
    }
  }
  return { artist: '', title: raw }
}

function sourceMount(source: Record<string, unknown>): string | null {
  const listenUrl = source.listenurl ?? source.listen_url
  if (typeof listenUrl !== 'string' || !listenUrl) return null
  try {
    return normalizeMount(new URL(listenUrl, 'http://icecast.local').pathname)
  } catch {
    return normalizeMount(listenUrl)
  }
}

/** Consulta status-json.xsl y extrae la fuente que corresponde al mountpoint. */
async function fetchIcecastSource(statusUrl: string, mount: string, signal: AbortSignal): Promise<ParsedSource> {
  const response = await fetch(statusUrl, { signal, headers: { Accept: 'application/json' }, cache: 'no-store' })
  if (!response.ok) throw new Error(`Icecast respondió ${response.status}`)

  const data: unknown = await response.json()
  const icestats = isRecord(data) && isRecord(data.icestats) ? data.icestats : null
  const rawSource = icestats?.source
  const sources: Record<string, unknown>[] = Array.isArray(rawSource)
    ? rawSource.filter(isRecord)
    : isRecord(rawSource)
      ? [rawSource]
      : []

  const offline: ParsedSource = { artist: '', title: '', listeners: 0, isLive: false }
  if (sources.length === 0) return offline

  const matched = sources.find((source) => sourceMount(source) === mount)
  // Si el servidor solo publica una fuente sin listenurl, se asume que es la nuestra.
  const source = matched ?? (sources.length === 1 && sourceMount(sources[0]) === null ? sources[0] : null)
  if (!source) return offline

  const rawTitle = String(source.title ?? source.yp_currently_playing ?? '').trim()
  const { artist, title } = splitIcecastTitle(rawTitle)
  const listenerValue = typeof source.listeners === 'number' ? source.listeners : Number(source.listeners)
  const listeners = Number.isFinite(listenerValue) ? listenerValue : null

  return { artist, title, listeners, isLive: true }
}

function simulatedTrackAt(playlist: SimulatedTrack[], slot: number, offset: number): SimulatedTrack {
  const index = (((slot + offset) % playlist.length) + playlist.length) % playlist.length
  return playlist[index]
}

function simulatedListeners(mount: string, nowMs: number): number {
  const seed = hashString(mount)
  const base = 90 + (seed % 70)
  const wave = 22 * Math.sin(nowMs / 21_000 + seed)
  const jitter = Math.floor(nowMs / 7_000) % 5
  return Math.max(0, Math.round(base + wave + jitter))
}

export function useIcecast(
  mountpoint: MaybeRefOrGetter<string>,
  options: UseIcecastOptions = {},
): UseIcecastReturn {
  const intervalMs = Math.max(2000, options.intervalMs ?? 10_000)
  const historyLimit = Math.max(1, options.historyLimit ?? 8)
  const simulate = options.simulate !== false
  const trackDurationMs = Math.max(options.simulatedTrackDurationMs ?? intervalMs * 5, 12_000)
  const initialHistory = Math.max(0, options.initialHistory ?? 3)
  const envStatusUrl = (import.meta.env.VITE_ICECAST_STATUS_URL ?? '').trim()

  const mount: ComputedRef<string> = computed(() => normalizeMount(toValue(mountpoint)))
  const statusUrl: ComputedRef<string> = computed(() => {
    const explicit = toValue(options.statusUrl)
    return (typeof explicit === 'string' ? explicit.trim() : '') || envStatusUrl
  })

  const metadata = ref<TrackMetadata | null>(null)
  const history = ref<TrackHistoryItem[]>([])
  const listeners = ref<number | null>(null)
  const isLive = ref(false)
  const isLoading = ref(options.autoStart !== false)
  const error = ref<string | null>(null)
  const mode = ref<IcecastMode | null>(null)
  const lastUpdatedAt = ref<number | null>(null)

  // Caché por mountpoint (no reactiva): permite volver a una emisora sin perder su historial.
  const historyByMount = new Map<string, TrackHistoryItem[]>()
  const startedAtByMount = new Map<string, { key: string; startedAt: string }>()
  const backfilledMounts = new Set<string>()

  let running = false
  let disposed = false
  let timer: ReturnType<typeof setInterval> | null = null
  let inFlight: AbortController | null = null
  let generation = 0

  function hydrateFromCache(mountKey: string): void {
    const list = historyByMount.get(mountKey) ?? []
    const last = list[0] ?? null
    metadata.value = last ? { ...last } : null
    history.value = list.map((item) => ({ ...item }))
    listeners.value = last?.listeners ?? null
    isLive.value = last?.isLive ?? false
    mode.value = last?.source ?? null
    error.value = null
    lastUpdatedAt.value = null
  }

  async function poll(): Promise<void> {
    if (disposed) return
    const mountKey = mount.value
    const myGeneration = ++generation
    inFlight?.abort()
    const controller = new AbortController()
    inFlight = controller

    let source: ParsedSource | null = null
    let nextMode: IcecastMode = 'simulated'
    let failure: string | null = null
    const endpoint = statusUrl.value

    if (endpoint) {
      try {
        source = await fetchIcecastSource(endpoint, mountKey, controller.signal)
        nextMode = 'icecast'
      } catch (caught) {
        if (controller.signal.aborted || disposed) return
        failure = caught instanceof Error ? caught.message : 'error desconocido'
      }
    }

    // Una respuesta más reciente ya reemplazó a esta solicitud.
    if (disposed || myGeneration !== generation || mountKey !== mount.value) return

    const nowMs = Date.now()
    const backfill: TrackMetadata[] = []

    if (source === null && endpoint && !simulate) {
      metadata.value = null
      history.value = []
      listeners.value = null
      isLive.value = false
      mode.value = 'icecast'
      error.value = `No se pudo consultar Icecast${failure ? `: ${failure}` : '.'}`
      lastUpdatedAt.value = nowMs
      isLoading.value = false
      return
    }

    if (source === null) {
      if (!simulate) {
        error.value = 'Esta emisora no tiene un endpoint de Icecast configurado.'
        isLoading.value = false
        return
      }
      // --- Metadatos simulados (mismo shape que el modo real) ---
      const slot = Math.floor(nowMs / trackDurationMs)
      const offset = hashString(mountKey)
      const playlist = SIMULATED_PLAYLISTS[mountKey] ?? GENERIC_PLAYLIST
      const current = simulatedTrackAt(playlist, slot, offset)
      source = {
        artist: current.artist,
        title: current.title,
        album: current.album ?? null,
        listeners: simulatedListeners(mountKey, nowMs),
        isLive: true,
        startedAt: new Date(slot * trackDurationMs).toISOString(),
      }
      nextMode = 'simulated'

      const existing = historyByMount.get(mountKey)
      if (!backfilledMounts.has(mountKey) && initialHistory > 0 && (!existing || existing.length === 0)) {
        // Rellena temas anteriores (del más reciente al más antiguo) para que el historial no nazca vacío.
        for (let i = 1; i <= initialHistory; i++) {
          const pastSlot = slot - i
          const past = simulatedTrackAt(playlist, pastSlot, offset)
          backfill.push({
            title: past.title,
            artist: past.artist,
            album: past.album ?? null,
            startedAt: new Date(pastSlot * trackDurationMs).toISOString(),
            listeners: null,
            isLive: true,
            mountpoint: mountKey,
            source: 'simulated',
          })
        }
      }
      backfilledMounts.add(mountKey)
    }

    // --- Construcción del TrackMetadata con detección de cambio de tema ---
    const key = `${source.artist}::${source.title}`
    const previous = startedAtByMount.get(mountKey)
    const startedAt =
      source.startedAt ?? (previous && previous.key === key ? previous.startedAt : new Date(nowMs).toISOString())
    startedAtByMount.set(mountKey, { key, startedAt })

    const track: TrackMetadata = {
      title: source.title || (source.isLive ? 'Señal en vivo' : 'Sin señal'),
      artist: source.artist,
      album: source.album ?? null,
      startedAt,
      listeners: source.listeners,
      isLive: source.isLive,
      mountpoint: mountKey,
      source: nextMode,
    }

    // --- Historial por mountpoint ---
    const list = historyByMount.get(mountKey) ?? []
    if (source.isLive) {
      const last = list[0]
      const sameTrack = Boolean(last && last.title === track.title && last.artist === track.artist)
      if (sameTrack && last) {
        last.listeners = track.listeners
        last.isLive = track.isLive
      } else {
        list.unshift({ ...track, id: `${mountKey}@${startedAt}@${nowMs}` })
        for (const older of backfill) list.push({ ...older, id: `${mountKey}@${older.startedAt}@backfill` })
        if (list.length > historyLimit) list.length = historyLimit
      }
      historyByMount.set(mountKey, list)
    }

    if (mountKey === mount.value) {
      metadata.value = track
      history.value = list.map((item) => ({ ...item }))
      listeners.value = track.listeners ?? null
      isLive.value = track.isLive
      mode.value = nextMode
      error.value = null
      lastUpdatedAt.value = nowMs
      isLoading.value = false
    }
  }

  function tick(): void {
    if (typeof document !== 'undefined' && document.hidden) return
    void poll()
  }

  function stopTimer(): void {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  function cancelInFlight(): void {
    generation++
    inFlight?.abort()
    inFlight = null
  }

  function start(): void {
    if (running || disposed) return
    running = true
    if (!metadata.value) isLoading.value = true
    stopTimer()
    timer = setInterval(tick, intervalMs)
    void poll()
  }

  function stop(): void {
    running = false
    stopTimer()
    cancelInFlight()
    isLoading.value = false
  }

  async function refresh(): Promise<void> {
    await poll()
  }

  function onVisibilityChange(): void {
    if (running && typeof document !== 'undefined' && !document.hidden) void poll()
  }

  // Cambio de emisora/mountpoint: cancelar lo anterior, rehidratar caché y reiniciar el intervalo.
  watch(mount, (next, previous) => {
    stopTimer()
    cancelInFlight()
    if (previous) startedAtByMount.delete(previous)
    hydrateFromCache(next)
    if (running) {
      if (!metadata.value) isLoading.value = true
      timer = setInterval(tick, intervalMs)
      void poll()
    }
  })

  // El endpoint puede cambiar (p. ej. al editar la emisora): refresca al vuelo.
  watch(statusUrl, () => {
    if (running) void poll()
  })

  watch(
    () => options.autoStart !== false,
    (enabled) => {
      if (enabled) start()
      else stop()
    },
    { immediate: true },
  )

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange)

  function dispose(): void {
    if (disposed) return
    disposed = true
    stop()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange)
  }

  if (getCurrentScope()) onScopeDispose(dispose)

  return { metadata, history, listeners, isLive, isLoading, error, mode, lastUpdatedAt, refresh, start, stop }
}
