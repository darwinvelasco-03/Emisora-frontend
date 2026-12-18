/**
 * Reproductor global de la radio en vivo.
 *
 * El elemento `HTMLAudioElement` vive fuera del estado reactivo (módulo) para
 * que el audio siga sonando aunque el usuario cambie de vista; el store expone
 * estado tipado (`isPlaying`, `volume`, `streamUrl`, `metadata`) y el historial
 * de temas de la emisora que se está monitoreando.
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Station, TrackHistoryItem, TrackMetadata } from '@/types/radio'

const VOLUME_KEY = 'emisora.player.volume'
const HISTORY_LIMIT = 10

export type PlayerStation = Pick<Station, 'slug' | 'name' | 'streamUrl' | 'mountpoint'>

let audio: HTMLAudioElement | null = null
let loadedStreamUrl: string | null = null

// Exponer en window para depuración E2E
if (typeof window !== 'undefined') {
  ;(window as any).__emisora_audio = () => audio
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(1, Math.max(0, value))
}

function readStoredVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY)
    if (raw !== null) {
      const parsed = Number(raw)
      if (Number.isFinite(parsed)) return clamp01(parsed)
    }
  } catch {
    // Sin localStorage: volumen por defecto.
  }
  return 0.8
}

function persistVolume(value: number): void {
  try {
    window.localStorage.setItem(VOLUME_KEY, String(value))
  } catch {
    // Ignorar cuota / modo privado.
  }
}

export const usePlayerStore = defineStore('player', () => {
  const isPlaying = ref(false)
  const isLoading = ref(false)
  const volume = ref(readStoredVolume())
  const muted = ref(false)
  const streamUrl = ref<string | null>(null)
  const stationSlug = ref<string | null>(null)
  const stationName = ref<string | null>(null)
  const stationMountpoint = ref<string | null>(null)
  const metadata = ref<TrackMetadata | null>(null)
  const history = ref<TrackHistoryItem[]>([])
  const metadataMountpoint = ref<string | null>(null)
  const error = ref<string | null>(null)

  const hasStation = computed(() => stationSlug.value !== null)
  const volumePercent = computed(() => Math.round(volume.value * 100))

  function ensureAudio(): HTMLAudioElement {
    if (audio) return audio
    const element = new Audio()
    element.preload = 'none'
    element.volume = volume.value
    element.muted = muted.value

    element.addEventListener('playing', () => {
      if (audio !== element) return
      isPlaying.value = true
      isLoading.value = false
      error.value = null
      console.log('[PlayerStore] playing event fired, isPlaying=true')
    })
    element.addEventListener('timeupdate', () => {
      // Fallback: some live streams don't fire 'playing' reliably
      if (audio !== element) return
      if (!isPlaying.value && element.currentTime > 0 && !element.paused) {
        isPlaying.value = true
        isLoading.value = false
        error.value = null
        console.log('[PlayerStore] timeupdate fallback triggered isPlaying=true')
      }
    })
    element.addEventListener('waiting', () => {
      if (audio === element && !isPlaying.value) isLoading.value = true
    })
    element.addEventListener('stalled', () => {
      if (audio === element && !isPlaying.value) isLoading.value = true
    })
    element.addEventListener('pause', () => {
      if (audio !== element) return
      isPlaying.value = false
      isLoading.value = false
      console.log('[PlayerStore] pause event fired, isPlaying=false')
    })
    element.addEventListener('error', () => {
      // Sin stream cargado (p. ej. tras reset) el evento no es un fallo real.
      if (audio !== element || !loadedStreamUrl) return
      isPlaying.value = false
      isLoading.value = false
      error.value = 'No se pudo conectar con la señal en vivo. Comprueba el stream e inténtalo de nuevo.'
    })

    audio = element
    return element
  }

  async function play(station: PlayerStation): Promise<void> {
    const element = ensureAudio()
    const switchingStation = stationSlug.value !== station.slug
    console.log(station.name, 'Prueba de nombre')
    if (switchingStation) {
      stationSlug.value = station.slug
      stationName.value = station.name
      stationMountpoint.value = station.mountpoint
      streamUrl.value = station.streamUrl
      // Si el feed monitoreado es de otra emisora, el historial visible se reinicia.
      if (metadataMountpoint.value !== station.mountpoint) {
        metadataMountpoint.value = station.mountpoint
        metadata.value = null
        history.value = []
      }
    }

    error.value = null

    // Cambio de emisora: se detiene la señal anterior antes de cargar la nueva.
    if (loadedStreamUrl !== station.streamUrl) {
      element.pause()
      loadedStreamUrl = station.streamUrl
      element.src = station.streamUrl
      element.load()
    }

    element.volume = volume.value
    element.muted = muted.value
    isLoading.value = true

    try {
      await element.play()
    } catch (caught) {
      // AbortError: otra llamada a play()/pause() interrumpió esta; no es un fallo.
      if (caught instanceof DOMException && caught.name === 'AbortError') return
      if (loadedStreamUrl !== station.streamUrl) return
      isLoading.value = false
      isPlaying.value = false
      const blocked = caught instanceof DOMException && caught.name === 'NotAllowedError'
      error.value = blocked
        ? 'El navegador bloqueó la reproducción. Pulsa play para escuchar.'
        : 'No se pudo conectar con la señal en vivo. Comprueba el stream e inténtalo de nuevo.'
    }
  }

  function pause(): void {
    if (audio) audio.pause()
    isPlaying.value = false
    isLoading.value = false
  }

  async function toggle(station: PlayerStation): Promise<void> {
    if (stationSlug.value === station.slug && isPlaying.value) pause()
    else await play(station)
  }

  function setVolume(value: number): void {
    const next = clamp01(value)
    volume.value = next
    if (audio) audio.volume = next
    // Mover el deslizador con el silencio activo devuelve el sonido.
    if (next > 0 && muted.value) {
      muted.value = false
      if (audio) audio.muted = false
    }
    persistVolume(next)
  }

  function toggleMute(): void {
    muted.value = !muted.value
    if (audio) audio.muted = muted.value
  }

  /**
   * Recibe los metadatos del polling de Icecast de la emisora que se está
   * viendo. Mantiene `metadata` y un historial sin duplicados consecutivos.
   */
  function attachMetadata(track: TrackMetadata | null): void {
    if (!track) {
      metadata.value = null
      return
    }
    if (metadataMountpoint.value !== track.mountpoint) {
      metadataMountpoint.value = track.mountpoint
      history.value = []
    }
    if (!track.isLive) {
      metadata.value = track
      return
    }
    const last = history.value[0]
    if (last && last.title === track.title && last.artist === track.artist) {
      history.value[0] = { ...last, listeners: track.listeners, isLive: true }
      metadata.value = history.value[0]
      return
    }
    const item: TrackHistoryItem = {
      ...track,
      id: `${track.mountpoint}@${track.startedAt}@${Date.now()}`,
    }
    history.value = [item, ...history.value].slice(0, HISTORY_LIMIT)
    metadata.value = item
  }

  /** El reproductor dejó de monitorear ese mountpoint (desmontaje de la vista). */
  function detachMetadata(mountpoint: string): void {
    if (metadataMountpoint.value !== mountpoint) return
    metadataMountpoint.value = null
    metadata.value = null
    history.value = []
  }

  /** Detiene todo y olvida la emisora (cierre de sesión). */
  function reset(): void {
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    loadedStreamUrl = null
    isPlaying.value = false
    isLoading.value = false
    streamUrl.value = null
    stationSlug.value = null
    stationName.value = null
    stationMountpoint.value = null
    metadata.value = null
    metadataMountpoint.value = null
    history.value = []
    error.value = null
  }

  return {
    isPlaying,
    isLoading,
    volume,
    volumePercent,
    muted,
    streamUrl,
    stationSlug,
    stationName,
    stationMountpoint,
    metadata,
    history,
    error,
    hasStation,
    play,
    pause,
    toggle,
    setVolume,
    toggleMute,
    attachMetadata,
    detachMetadata,
    reset,
  }
})
