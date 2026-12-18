/**
 * Store central para operaciones de biblioteca musical.
 * Persistencia multi-tenant: cada estación tiene su propia biblioteca aislada.
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { http } from '@/services/http'

export interface LibraryTrack {
  id: string
  title: string
  artist: string
  album?: string | null
  duration: number
  filePath: string
  mimeType: string
  size: number
  stationId: string
  uploadedAt?: string
}

interface TracksResponse {
  items: LibraryTrack[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

interface PlaylistResponse {
  id: string
  stationId: string
  tracks: Array<LibraryTrack & { playlistItemId: string; position: number; scheduledAt?: string | null }>
}

export const useMusicLibraryStore = defineStore('musicLibraryStore', () => {
  const tracksByStation = ref<Record<string, LibraryTrack[]>>({})
  const loadingByStation = ref<Record<string, boolean>>({})
  const playlistByStation = ref<Record<string, PlaylistResponse | null>>({})

  function isTracksLoading(stationSlug: string): boolean {
    return !!loadingByStation.value[stationSlug]
  }

  async function loadTracks(stationSlug: string): Promise<LibraryTrack[]> {
    loadingByStation.value[stationSlug] = true
    try {
      const res = await http.get<TracksResponse>(`/stations/${encodeURIComponent(stationSlug)}/tracks`)
      tracksByStation.value[stationSlug] = res.items ?? []
      return tracksByStation.value[stationSlug]
    } finally {
      loadingByStation.value[stationSlug] = false
    }
  }

  async function loadPlaylist(stationSlug: string): Promise<PlaylistResponse | null> {
    const res = await http.get<PlaylistResponse>(`/stations/${encodeURIComponent(stationSlug)}/playlist`)
    playlistByStation.value[stationSlug] = res
    return res
  }

  /**
   * Sube un archivo de audio como track. Usa fetch directo para multipart.
   */
  async function uploadTrack(
    stationSlug: string,
    file: File,
    meta: { title: string; artist: string; album?: string; duration: number },
    token: string | null,
  ): Promise<LibraryTrack> {
    const base = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')
    const url = `${base}/stations/${encodeURIComponent(stationSlug)}/tracks`
    const form = new FormData()
    form.append('file', file)
    form.append('title', meta.title)
    form.append('artist', meta.artist)
    if (meta.album) form.append('album', meta.album)
    form.append('duration', String(meta.duration))

    const headers: Record<string, string> = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`

    const response = await fetch(url, { method: 'POST', headers, body: form })
    const text = await response.text()
    let parsed: any = null
    try { parsed = text ? JSON.parse(text) : null } catch { parsed = text }

    if (!response.ok) {
      const msg = parsed?.error?.message || parsed?.error || `Error ${response.status} al subir el track`
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg))
    }

    const created = parsed as LibraryTrack
    if (!tracksByStation.value[stationSlug]) tracksByStation.value[stationSlug] = []
    tracksByStation.value[stationSlug] = [created, ...tracksByStation.value[stationSlug]]
    return created
  }

  async function deleteTrack(stationSlug: string, trackId: string): Promise<void> {
    await http.delete<{ ok: boolean }>(`/stations/${encodeURIComponent(stationSlug)}/tracks/${encodeURIComponent(trackId)}`)
    tracksByStation.value[stationSlug] = (tracksByStation.value[stationSlug] ?? []).filter((t) => t.id !== trackId)
    const pl = playlistByStation.value[stationSlug]
    if (pl) pl.tracks = pl.tracks.filter((t) => t.id !== trackId)
  }

  function getTracks(stationSlug: string): LibraryTrack[] {
    return tracksByStation.value[stationSlug] ?? []
  }

  return {
    tracksByStation,
    loadingByStation,
    playlistByStation,
    isTracksLoading,
    loadTracks,
    loadPlaylist,
    uploadTrack,
    deleteTrack,
    getTracks,
  }
})
