/**
 * Rutas de gestión de biblioteca musical multi-tenant.
 *
 * Cada estación tiene su propia biblioteca aislada.
 * Los archivos se almacenan en /media/station_<id>/...
 */
import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { prisma } from '../db/client'
import { HttpError } from '../errors'
import { userFromRequest } from '../plugins/auth'
import { pipeline } from 'node:stream/promises'
import { createWriteStream, createReadStream, statSync } from 'node:fs'
import { join, extname, basename } from 'node:path'
import { randomUUID } from 'node:crypto'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const MEDIA_ROOT = process.env.MEDIA_ROOT ?? '/media'
const MAX_FILE_SIZE = 100 * 1024 * 1024 // 100 MB
const ALLOWED_MIME = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/flac', 'audio/ogg', 'audio/aac']

function stationMediaDir(stationSlug: string): string {
  return join(MEDIA_ROOT, stationSlug)
}

function sanitizeFilename(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // quita acentos
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .substring(0, 200)
}

function getAudioDuration(filePath: string): number {
  try {
    const output = execSync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`, { encoding: 'utf-8' })
    return Math.max(1, Math.round(parseFloat(output.trim()) || 0))
  } catch {
    return 0
  }
}

export async function musicRoutes(app: FastifyInstance): Promise<void> {
  // ──────────────────────────────────────────────────────────────
  // LISTAR TRACKS (paginado, búsqueda, orden)
  // GET /stations/:slug/tracks?query=&page=1&pageSize=20&sortBy=uploadedAt&sortOrder=desc
  // ──────────────────────────────────────────────────────────────
  app.get<{ Params: { slug: string } }>('/stations/:slug/tracks', async (request) => {
    const user = await userFromRequest(request)
    const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
    if (!station) throw new HttpError(404, 'STATION_NOT_FOUND', 'Emisora no encontrada')
    if (user.role !== 'SUPER_ADMIN' && station.ownerId !== user.id) {
      throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos para ver esta biblioteca')
    }

    const query = request.query as {
      query?: string
      page?: string
      pageSize?: string
      sortBy?: 'title' | 'artist' | 'album' | 'duration' | 'uploadedAt'
      sortOrder?: 'asc' | 'desc'
    }

    const page = Math.max(1, parseInt(query.page ?? '1', 10))
    const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize ?? '20', 10)))
    const sortBy = query.sortBy ?? 'uploadedAt'
    const sortOrder = query.sortOrder ?? 'desc'

    const where: Prisma.TrackWhereInput = { stationId: station.id }
    if (query.query) {
      const q = query.query.trim()
      where.OR = [
        { title: { contains: q } },
        { artist: { contains: q } },
        { album: { contains: q } },
      ]
    }

    const [items, total] = await Promise.all([
      prisma.track.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.track.count({ where }),
    ])

    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
  })

  // ──────────────────────────────────────────────────────────────
  // SUBIR TRACK
  // POST /stations/:slug/tracks  (multipart/form-data: file, title, artist, album?, duration)
  // ──────────────────────────────────────────────────────────────
  app.post<{ Params: { slug: string } }>('/stations/:slug/tracks', async (request) => {
    const user = await userFromRequest(request)
    const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
    if (!station) throw new HttpError(404, 'STATION_NOT_FOUND', 'Emisora no encontrada')
    if (user.role !== 'SUPER_ADMIN' && station.ownerId !== user.id) {
      throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos para subir a esta biblioteca')
    }

    const data = await request.file()
    if (!data) throw new HttpError(400, 'NO_FILE', 'No se envió ningún archivo')

    const file = data.file
    // fields puede ser MultipartFields (string | string[])[], normalizar
    const rawFields = data.fields as Record<string, string | string[] | undefined>
    const fields: Record<string, string> = {}
    for (const [key, value] of Object.entries(rawFields)) {
      fields[key] = Array.isArray(value) ? value[0] : (value ?? '')
    }

    // Validaciones
    if (!ALLOWED_MIME.includes(data.mimetype)) {
      throw new HttpError(400, 'INVALID_MIME', `Tipo no permitido. Usa: ${ALLOWED_MIME.join(', ')}`)
    }

    const title = fields.title?.trim() ?? basename(data.filename, extname(data.filename))
    const artist = fields.artist?.trim() ?? 'Desconocido'
    const album = fields.album?.trim() ?? null
    // La duración se calcula después de guardar el archivo usando ffprobe

    if (!title) throw new HttpError(400, 'MISSING_TITLE', 'El título es obligatorio')

    // Guardar archivo - usar nombre determinístico basado en hash del título
    const mediaDir = stationMediaDir(station.slug)
    const ext = extname(data.filename) || '.mp3'
    const titleHash = createHash('md5').update(title).digest('hex').substring(0, 8)
    const safeName = `${sanitizeFilename(title)}_${titleHash}${ext}`
    const relativePath = `${station.slug}/${safeName}`
    const absolutePath = join(mediaDir, safeName)

    await pipeline(file, createWriteStream(absolutePath))

    const stats = statSync(absolutePath)
    if (stats.size > MAX_FILE_SIZE) {
      throw new HttpError(400, 'FILE_TOO_LARGE', `Máximo ${MAX_FILE_SIZE / 1024 / 1024} MB`)
    }

    // Calcular duración real del archivo usando ffprobe
    const duration = getAudioDuration(absolutePath)

    // Crear track en BD
    const track = await prisma.track.create({
      data: {
        id: `trk_${randomUUID()}`,
        title,
        artist,
        album,
        duration,
        filePath: relativePath,
        mimeType: data.mimetype,
        size: stats.size,
        stationId: station.id,
      },
    })

    // Añadir al final de la playlist principal
    const playlist = await prisma.playlist.findUnique({ where: { stationId: station.id } })
    if (playlist) {
      const lastPos = await prisma.playlistTrack.aggregate({
        where: { playlistId: playlist.id },
        _max: { position: true },
      })
      await prisma.playlistTrack.create({
        data: {
          id: `plt_${randomUUID()}`,
          playlistId: playlist.id,
          trackId: track.id,
          position: (lastPos._max.position ?? -1) + 1,
        },
      })
    }

    return track
  })

  // ──────────────────────────────────────────────────────────────
  // CREAR TRACK DESDE ARCHIVO EXISTENTE (solo admin/SUPER_ADMIN)
  // POST /stations/:slug/tracks/existing
  // Body: { filePath, title, artist, album?, duration, mimeType, size }
  // ──────────────────────────────────────────────────────────────
  app.post<{ Params: { slug: string }; Body: { filePath: string; title: string; artist: string; album?: string; duration: number; mimeType: string; size: number } }>(
    '/stations/:slug/tracks/existing',
    async (request) => {
      const user = await userFromRequest(request)
      const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
      if (!station) throw new HttpError(404, 'STATION_NOT_FOUND', 'Emisora no encontrada')
      if (user.role !== 'SUPER_ADMIN' && station.ownerId !== user.id) {
        throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos para crear tracks en esta biblioteca')
      }

      const { filePath, title, artist, album, duration, mimeType, size } = request.body

      if (!filePath || !title || !artist || !duration || !mimeType || !size) {
        throw new HttpError(400, 'MISSING_FIELDS', 'Campos requeridos: filePath, title, artist, duration, mimeType, size')
      }

      // Verificar que el archivo existe
      const absolutePath = join(MEDIA_ROOT, filePath)
      let stats
      try {
        stats = statSync(absolutePath)
      } catch {
        throw new HttpError(404, 'FILE_NOT_FOUND', `Archivo no encontrado: ${filePath}`)
      }

      if (stats.size !== size) {
        throw new HttpError(400, 'SIZE_MISMATCH', 'El tamaño del archivo no coincide')
      }

      // Crear track en BD
      const track = await prisma.track.create({
        data: {
          id: `trk_${randomUUID()}`,
          title: title.trim(),
          artist: artist.trim(),
          album: album?.trim() ?? null,
          duration,
          filePath,
          mimeType,
          size,
          stationId: station.id,
        },
      })

      // Añadir al final de la playlist principal
      const playlist = await prisma.playlist.findUnique({ where: { stationId: station.id } })
      if (playlist) {
        const lastPos = await prisma.playlistTrack.aggregate({
          where: { playlistId: playlist.id },
          _max: { position: true },
        })
        await prisma.playlistTrack.create({
          data: {
            id: `plt_${randomUUID()}`,
            playlistId: playlist.id,
            trackId: track.id,
            position: (lastPos._max.position ?? -1) + 1,
          },
        })
      }

      return track
    }
  )

  // ──────────────────────────────────────────────────────────────
  // DESCARGAR / STREAM TRACK
  // GET /stations/:slug/tracks/:trackId/stream
  // ──────────────────────────────────────────────────────────────
  app.get<{ Params: { slug: string; trackId: string } }>('/stations/:slug/tracks/:trackId/stream', async (request, reply) => {
    const track = await prisma.track.findUnique({ where: { id: request.params.trackId } })
    if (!track) throw new HttpError(404, 'TRACK_NOT_FOUND', 'Track no encontrado')

    // Verificar que pertenece a la estación del slug
    const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
    if (!station || track.stationId !== station.id) {
      throw new HttpError(404, 'TRACK_NOT_FOUND', 'Track no encontrado')
    }

    const absolutePath = join(MEDIA_ROOT, track.filePath)
    try {
      statSync(absolutePath)
    } catch {
      throw new HttpError(404, 'FILE_MISSING', 'Archivo no encontrado en disco')
    }

    // Range requests para seeking en audio
    const range = request.headers.range
    const stat = statSync(absolutePath)
    const fileSize = stat.size

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-')
      const start = parseInt(parts[0], 10)
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1
      const chunkSize = end - start + 1

      reply.header('Content-Range', `bytes ${start}-${end}/${fileSize}`)
      reply.header('Accept-Ranges', 'bytes')
      reply.header('Content-Length', chunkSize.toString())
      reply.header('Content-Type', track.mimeType)
      reply.status(206)

      const stream = createReadStream(absolutePath, { start, end })
      return reply.send(stream)
    }

    reply.header('Content-Length', fileSize.toString())
    reply.header('Content-Type', track.mimeType)
    reply.header('Accept-Ranges', 'bytes')
    return reply.send(createReadStream(absolutePath))
  })

  // ──────────────────────────────────────────────────────────────
  // ELIMINAR TRACK
  // DELETE /stations/:slug/tracks/:trackId
  // ──────────────────────────────────────────────────────────────
  app.delete<{ Params: { slug: string; trackId: string } }>('/stations/:slug/tracks/:trackId', async (request) => {
    const user = await userFromRequest(request)
    const track = await prisma.track.findUnique({ where: { id: request.params.trackId } })
    if (!track) throw new HttpError(404, 'TRACK_NOT_FOUND', 'Track no encontrado')

    const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
    if (!station || track.stationId !== station.id) {
      throw new HttpError(404, 'TRACK_NOT_FOUND', 'Track no encontrado')
    }
    if (user.role !== 'SUPER_ADMIN' && station.ownerId !== user.id) {
      throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos para borrar de esta biblioteca')
    }

    // Borrar de playlist primero
    await prisma.playlistTrack.deleteMany({ where: { trackId: track.id } })
    // Borrar track
    await prisma.track.delete({ where: { id: track.id } })
    // Borrar archivo físico (opcional: comentar si quieres mantener archivo)
    const absolutePath = join(MEDIA_ROOT, track.filePath)
    try {
      const { unlinkSync } = await import('node:fs')
      unlinkSync(absolutePath)
    } catch {}

    return { ok: true }
  })

  // ──────────────────────────────────────────────────────────────
  // PLAYLIST: OBTENER por SLUG (frontend)
  // GET /stations/:slug/playlist
  // ──────────────────────────────────────────────────────────────
  app.get<{ Params: { slug: string } }>('/stations/:slug/playlist', async (request) => {
    const user = await userFromRequest(request)
    const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
    if (!station) throw new HttpError(404, 'STATION_NOT_FOUND', 'Emisora no encontrada')
    if (user.role !== 'SUPER_ADMIN' && station.ownerId !== user.id) {
      throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos')
    }

    const playlist = await prisma.playlist.findUnique({
      where: { stationId: station.id },
      include: {
        tracks: {
          orderBy: { position: 'asc' },
          include: { track: true },
        },
      },
    })
    if (!playlist) throw new HttpError(404, 'PLAYLIST_NOT_FOUND', 'Playlist no encontrada')

    return {
      ...playlist,
      tracks: playlist.tracks.map((pt) => ({
        ...pt.track,
        playlistItemId: pt.id,
        position: pt.position,
        scheduledAt: pt.scheduledAt,
      })),
    }
  })

  // ──────────────────────────────────────────────────────────────
  // PLAYLIST: OBTENER por ID (source client - sin auth)
  // GET /stations/id/:stationId/playlist
  // ──────────────────────────────────────────────────────────────
  app.get<{ Params: { stationId: string } }>('/stations/id/:stationId/playlist', async (request) => {
    // Sin autenticación: el source client no tiene token
    // Solo valida que la estación exista
    const station = await prisma.station.findUnique({ where: { id: request.params.stationId } })
    if (!station) throw new HttpError(404, 'STATION_NOT_FOUND', 'Emisora no encontrada')

    const playlist = await prisma.playlist.findUnique({
      where: { stationId: station.id },
      include: {
        tracks: {
          orderBy: { position: 'asc' },
          include: { track: true },
        },
      },
    })
    if (!playlist) throw new HttpError(404, 'PLAYLIST_NOT_FOUND', 'Playlist no encontrada')

    return {
      ...playlist,
      tracks: playlist.tracks.map((pt) => ({
        ...pt.track,
        playlistItemId: pt.id,
        position: pt.position,
        scheduledAt: pt.scheduledAt,
      })),
    }
  })

  // ──────────────────────────────────────────────────────────────
  // PLAYLIST: REORDENAR (drag & drop)
  // PUT /stations/:slug/playlist/reorder
  // Body: { trackId, newPosition }
  // ──────────────────────────────────────────────────────────────
  app.put<{ Params: { slug: string }; Body: { trackId: string; newPosition: number } }>(
    '/stations/:slug/playlist/reorder',
    async (request) => {
      const user = await userFromRequest(request)
      const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
      if (!station) throw new HttpError(404, 'STATION_NOT_FOUND', 'Emisora no encontrada')
      if (user.role !== 'SUPER_ADMIN' && station.ownerId !== user.id) {
        throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos')
      }

      const playlist = await prisma.playlist.findUnique({ where: { stationId: station.id } })
      if (!playlist) throw new HttpError(404, 'PLAYLIST_NOT_FOUND', 'Playlist no encontrada')

      const { trackId, newPosition } = request.body
      if (typeof newPosition !== 'number' || newPosition < 0) {
        throw new HttpError(400, 'INVALID_POSITION', 'Posición inválida')
      }

      const item = await prisma.playlistTrack.findFirst({
        where: { playlistId: playlist.id, trackId },
      })
      if (!item) throw new HttpError(404, 'TRACK_NOT_IN_PLAYLIST', 'El track no está en la playlist')

      const oldPos = item.position
      const targetPos = Math.min(newPosition, (await prisma.playlistTrack.count({ where: { playlistId: playlist.id } })) - 1)

      if (oldPos === targetPos) return { ok: true }

      // Desplazar los items entre oldPos y targetPos
      if (oldPos < targetPos) {
        // Mover hacia abajo: items en (oldPos, targetPos] suben -1
        await prisma.playlistTrack.updateMany({
          where: { playlistId: playlist.id, position: { gt: oldPos, lte: targetPos } },
          data: { position: { decrement: 1 } },
        })
      } else {
        // Mover hacia arriba: items en [targetPos, oldPos) bajan +1
        await prisma.playlistTrack.updateMany({
          where: { playlistId: playlist.id, position: { gte: targetPos, lt: oldPos } },
          data: { position: { increment: 1 } },
        })
      }

      await prisma.playlistTrack.update({
        where: { id: item.id },
        data: { position: targetPos },
      })

      return { ok: true }
    }
  )

  // ──────────────────────────────────────────────────────────────
  // PLAYLIST: ELIMINAR TRACK DE PLAYLIST
  // DELETE /stations/:slug/playlist/:trackId
  // ──────────────────────────────────────────────────────────────
  app.delete<{ Params: { slug: string; trackId: string } }>('/stations/:slug/playlist/:trackId', async (request) => {
    const user = await userFromRequest(request)
    const station = await prisma.station.findUnique({ where: { slug: request.params.slug } })
    if (!station) throw new HttpError(404, 'STATION_NOT_FOUND', 'Emisora no encontrada')
    if (user.role !== 'SUPER_ADMIN' && station.ownerId !== user.id) {
      throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos')
    }

    const playlist = await prisma.playlist.findUnique({ where: { stationId: station.id } })
    if (!playlist) throw new HttpError(404, 'PLAYLIST_NOT_FOUND', 'Playlist no encontrada')

    const item = await prisma.playlistTrack.findFirst({
      where: { playlistId: playlist.id, trackId: request.params.trackId },
    })
    if (!item) throw new HttpError(404, 'TRACK_NOT_IN_PLAYLIST', 'Track no está en la playlist')

    const oldPos = item.position
    await prisma.playlistTrack.delete({ where: { id: item.id } })

    // Reindexar posiciones posteriores
    await prisma.playlistTrack.updateMany({
      where: { playlistId: playlist.id, position: { gt: oldPos } },
      data: { position: { decrement: 1 } },
    })

    return { ok: true }
  })
}