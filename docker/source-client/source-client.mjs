/**
 * Cliente fuente multi-tenant para Icecast con ducking automático.
 *
 *  - Lee la playlist ordenada desde la API del backend (`/stations/:id/playlist`)
 *  - Reproduce cada track en orden (no aleatorio)
 *  - Actualiza metadata "now playing" en Icecast via admin API
 *  - Reconexión automática si falla ffmpeg o Icecast
 *  - Soporta crossfade básico (fade in/out entre tracks)
 *  - **DUCKING**: Monitoriza Icecast admin/stats; si detecta source live,
 *    reinicia ffmpeg con volumen 30% (ducking); al terminar live, 100%.
 *
 * Variables de entorno:
 *   ICECAST_HOST, ICECAST_PORT, SOURCE_PASSWORD
 *   STATION_ID, STATION_SLUG, MOUNTPOINT
 *   MEDIA_ROOT (default /media)
 *   API_URL (default http://host.docker.internal:3000)
 *   FETCH_INTERVAL_MS (intervalo playlist, default 60000)
 *   CROSSFADE_MS (fade in/out ms, default 5000)
 *   DUCKING_VOLUME (volumen durante live, default 0.3 = 30%)
 *   CHECK_LIVE_INTERVAL_MS (check live cada N ms, default 5000)
 */

import { spawn } from 'node:child_process'
import { join } from 'node:path'

const HOST = process.env.ICECAST_HOST ?? 'icecast'
const PORT = Number(process.env.ICECAST_PORT ?? 8000)
const SOURCE_PASSWORD = process.env.SOURCE_PASSWORD ?? 'source-dev-pass'
const ADMIN_USER = process.env.ADMIN_USER ?? 'admin'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin-dev-pass'
const STATION_ID = process.env.STATION_ID
const STATION_SLUG = process.env.STATION_SLUG
const MOUNTPOINT = process.env.MOUNTPOINT
const MEDIA_ROOT = process.env.MEDIA_ROOT ?? '/media'
const API_URL = process.env.API_URL ?? 'http://host.docker.internal:3000'
const FETCH_INTERVAL_MS = Math.max(60_000, Number(process.env.FETCH_INTERVAL_MS ?? 60_000))
const CROSSFADE_MS = Math.max(1_000, Number(process.env.CROSSFADE_MS ?? 5_000))
const DUCKING_VOLUME = Math.max(0.05, Math.min(1, Number(process.env.DUCKING_VOLUME ?? 0.3)))
const CHECK_LIVE_INTERVAL_MS = Math.max(2_000, Number(process.env.CHECK_LIVE_INTERVAL_MS ?? 5_000))

if (!STATION_ID || !MOUNTPOINT) {
  console.error('❌ STATION_ID y MOUNTPOINT son obligatorios')
  process.exit(1)
}

const MOUNT_PATH = MOUNTPOINT.startsWith('/') ? MOUNTPOINT : `/${MOUNTPOINT}`
const ICECAST_URL = `icecast://source:${encodeURIComponent(SOURCE_PASSWORD)}@${HOST}:${PORT}${MOUNT_PATH}`
const PLAYLIST_API = `${API_URL}/stations/id/${STATION_ID}/playlist`
const METADATA_API = `http://${HOST}:${PORT}/admin/metadata`
const STATS_API = `http://${HOST}:${PORT}/status-json.xsl`

// ─── Utilidades ───

function latin1PercentEncode(value) {
  return Array.from(Buffer.from(value, 'latin1'))
    .map(b => `%${b.toString(16).padStart(2, '0').toUpperCase()}`)
    .join('')
}

async function fetchPlaylist() {
  try {
    const res = await fetch(PLAYLIST_API, { headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    const tracks = data.tracks?.map(t => t.track || t).filter(t => t?.filePath) ?? []
    console.log(`[${MOUNT_PATH}] Playlist fetched successfully: ${tracks.length} tracks`)
    return tracks
  } catch (e) {
    console.warn(`[${MOUNT_PATH}] Error fetching playlist: ${e.message} | cause: ${e.cause?.message || 'none'} | code: ${e.code || 'none'}`)
    return []
  }
}

function buildFfmpegArgs(track, volume = 1.0) {
  // filePath ya incluye el slug de la estación (ej: "hermano/Test1.mp3")
  const filePath = join(MEDIA_ROOT, track.filePath)
  // Fade in/out para crossfade suave
  const fadeIn = `afade=t=in:st=0:d=${CROSSFADE_MS / 1000}`
  const fadeOut = `afade=t=out:st=${Math.max(0, track.duration - CROSSFADE_MS / 1000)}:d=${CROSSFADE_MS / 1000}`
  const volumeFilter = volume !== 1.0 ? `volume=${volume}` : ''
  const filters = [fadeIn, fadeOut, volumeFilter].filter(Boolean).join(',')
  const filter = `[0:a]${filters}[out]`

  return [
    '-hide_banner', '-loglevel', 'warning', '-nostdin',
    '-re', '-i', filePath,
    '-filter_complex', filter,
    '-map', '[out]',
    '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100',
    '-content_type', 'audio/mpeg', '-f', 'mp3', ICECAST_URL
  ]
}

async function updateMetadata(song) {
  lastMetadataSent = song
  const query = `mount=${encodeURIComponent(MOUNT_PATH)}&mode=updinfo&song=${latin1PercentEncode(song)}`
  const auth = `Basic ${Buffer.from(`${process.env.ADMIN_USER ?? 'admin'}:${process.env.ADMIN_PASSWORD ?? 'admin-dev-pass'}`).toString('base64')}`
  try {
    const res = await fetch(`${METADATA_API}?${query}`, { headers: { Authorization: auth } })
    if (!res.ok) console.warn(`[${MOUNT_PATH}] metadata update failed: ${res.status}`)
  } catch (e) {
    console.warn(`[${MOUNT_PATH}] metadata error: ${e.message}`)
  }
}

// ─── Ducking: Check if live source is connected ───

// Última metadata que enviamos: nos permite distinguir nuestro source de un DJ externo.
let lastMetadataSent = ''

function isOurSource(source) {
  const title = source?.title ?? ''
  return title === lastMetadataSent || title.startsWith('🔴 EN VIVO')
}

// Soporte para FORCE_LIVE_DETECTION: útil para pruebas E2E
const forceLiveDetection = process.env.FORCE_LIVE_DETECTION === 'true'

async function checkLiveSource() {
  // En modo forzado, siempre detectamos live para probar ducking
  if (forceLiveDetection) {
    console.log(`[${MOUNT_PATH}] 🔧 FORCE_LIVE_DETECTION ACTIVADO - simulando source externo para testing`)
    return true
  }
  try {
    const auth = `Basic ${Buffer.from(`${process.env.ADMIN_USER ?? 'admin'}:${process.env.ADMIN_PASSWORD ?? 'admin-dev-pass'}`).toString('base64')}`
    const res = await fetch(`${STATS_API}?mount=${encodeURIComponent(MOUNT_PATH)}`, { headers: { Authorization: auth } })
    if (!res.ok) return false
    const data = await res.json()
    // status-json.xsl: { icestats: { source: [...] } } — con filtro ?mount= puede ser objeto único.
    const sourceNode = data?.icestats?.source ?? data?.source ?? []
    const mountSources = (Array.isArray(sourceNode) ? sourceNode : [sourceNode]).filter(Boolean)

    // Un solo source conectado: es nuestro (nunca ducking).
    if (mountSources.length <= 1) return false
    // Hay un source más que no somos nosotros → DJ/live conectado al mismo mount.
    return mountSources.some(s => !isOurSource(s))
  } catch (e) {
    console.warn(`[${MOUNT_PATH}] Error checking live source: ${e.message}`)
    return false
  }
}

// ─── Reproducción con volumen dinámico ───

let shuttingDown = false
let currentChild = null
let currentTrackIndex = 0
let playlist = []
let currentVolume = 1.0
let isLiveSourceConnected = false
let liveCheckInterval = null

async function playNext() {
  if (shuttingDown) return
  if (playlist.length === 0) {
    console.log(`[${MOUNT_PATH}] Playlist vacía, esperando...`)
    await new Promise(r => setTimeout(r, 10_000))
    return loadPlaylist()
  }

  const track = playlist[currentTrackIndex]
  if (!track) {
    currentTrackIndex = 0
    return playNext()
  }

  const args = buildFfmpegArgs(track, currentVolume)

  console.log(`🎵 [${MOUNT_PATH}] ${track.artist} - ${track.title} (${track.duration}s) | Volume: ${Math.round(currentVolume * 100)}%`)

  return new Promise((resolve) => {
    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    currentChild = child

    let metadataUpdated = false
    const metadataTimeout = setTimeout(() => {
      if (!metadataUpdated) {
        console.warn(`[${MOUNT_PATH}] Timeout waiting for ffmpeg connection, updating metadata anyway`)
        updateMetadata(`${track.artist} - ${track.title}`).catch(e => console.warn(`Metadata update failed: ${e.message}`))
        metadataUpdated = true
      }
    }, 3000)

    child.stderr.on('data', (data) => {
      const output = data.toString()
      process.stderr.write(`[${MOUNT_PATH}] ${output}`)
      if (!metadataUpdated && (output.includes('Connected') || output.includes('connected') || output.includes('ICY') || output.includes('icy'))) {
        clearTimeout(metadataTimeout)
        metadataUpdated = true
        updateMetadata(`${track.artist} - ${track.title}`).catch(e => console.warn(`Metadata update failed: ${e.message}`))
      }
    })

    child.stdout.on('data', d => process.stdout.write(`[${MOUNT_PATH}] ${d}`))

    child.on('error', (err) => {
      console.error(`[${MOUNT_PATH}] ffmpeg spawn error: ${err.message}`)
      currentChild = null
      if (!shuttingDown) setTimeout(playNext, 3000)
    })

    child.on('exit', (code) => {
      currentChild = null
      if (shuttingDown) return resolve()

      if (code === 0 || code === null) {
        currentTrackIndex = (currentTrackIndex + 1) % playlist.length
        playNext().then(resolve)
      } else {
        const retryDelay = Math.min(3000 * 2 ** Math.floor(Math.random() * 3), 30000)
        console.warn(`[${MOUNT_PATH}] ffmpeg exited ${code}, retrying in ${retryDelay}ms`)
        setTimeout(() => playNext().then(resolve), retryDelay)
      }
    })
  })
}

async function loadPlaylist() {
  const newPlaylist = await fetchPlaylist()
  if (newPlaylist.length === 0) {
    console.warn(`[${MOUNT_PATH}] No tracks found, retrying in 60s`)
    setTimeout(loadPlaylist, 60_000)
    return
  }

  const changed = newPlaylist.length !== playlist.length ||
    newPlaylist.some((t, i) => playlist[i]?.id !== t.id)

  if (changed) {
    console.log(`[${MOUNT_PATH}] Playlist actualizada: ${newPlaylist.length} tracks`)
    playlist = newPlaylist
    currentTrackIndex = 0
  }
}

// ─── Live monitoring loop ───

async function monitorLiveSource() {
  if (shuttingDown) return
  
  console.log(`[${MOUNT_PATH}] 🔍 monitorLiveSource ejecutándose...`)
  try {
    const liveDetected = await checkLiveSource()
    
    if (liveDetected && !isLiveSourceConnected) {
      // ¡Live externo detectado! Iniciar ducking
      console.log(`🎙️ [${MOUNT_PATH}] Live externo detectado → DUCKING (${Math.round(DUCKING_VOLUME * 100)}%)`)
      isLiveSourceConnected = true
      currentVolume = DUCKING_VOLUME
      
      // Actualizar metadata a "EN VIVO"
      await updateMetadata(`🔴 EN VIVO - ${STATION_SLUG}`)
      
      // Reiniciar ffmpeg con volumen bajo
      if (currentChild) {
        console.log(`[${MOUNT_PATH}] Reiniciando ffmpeg con volumen ${Math.round(DUCKING_VOLUME * 100)}%`)
        currentChild.kill('SIGTERM')
      }
      
    } else if (!liveDetected && isLiveSourceConnected) {
      // Live externo terminó → restaurar volumen
      console.log(`🎵 [${MOUNT_PATH}] Live externo terminó → Volumen 100%`)
      isLiveSourceConnected = false
      currentVolume = 1.0
      
      // Restaurar metadata normal
      if (playlist[currentTrackIndex]) {
        const track = playlist[currentTrackIndex]
        await updateMetadata(`${track.artist} - ${track.title}`)
      }
      
      // Reiniciar ffmpeg con volumen normal
      if (currentChild) {
        console.log(`[${MOUNT_PATH}] Reiniciando ffmpeg con volumen 100%`)
        currentChild.kill('SIGTERM')
      }
    }
  } catch (e) {
    console.warn(`[${MOUNT_PATH}] Error en monitorLiveSource: ${e.message}`)
  }
}


// ─── Loop principal ───

async function mainLoop() {
  console.log(`[${MOUNT_PATH}] 🚀 mainLoop iniciado`)
  await loadPlaylist()
  if (playlist.length > 0) await playNext()

  // Refrescar playlist periódicamente
  setInterval(loadPlaylist, FETCH_INTERVAL_MS)
  console.log(`[${MOUNT_PATH}] ▶️ setInterval loadPlaylist configurado cada ${FETCH_INTERVAL_MS}ms`)
  
  // Monitor live source cada CHECK_LIVE_INTERVAL_MS
  liveCheckInterval = setInterval(monitorLiveSource, CHECK_LIVE_INTERVAL_MS)
  console.log(`[${MOUNT_PATH}] ▶️ setInterval monitorLiveSource configurado cada ${CHECK_LIVE_INTERVAL_MS}ms`)
}

function shutdown() {
  if (shuttingDown) return
  shuttingDown = true
  if (liveCheckInterval) clearInterval(liveCheckInterval)
  if (currentChild) currentChild.kill('SIGTERM')
  setTimeout(() => process.exit(0), 1500)
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

mainLoop().catch(e => {
  console.error(`[${MOUNT_PATH}] Fatal error: ${e.message}`)
  process.exit(1)
})