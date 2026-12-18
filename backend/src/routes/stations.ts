/**
 * Rutas del catálogo. El aislamiento se aplica en tres puntos:
 *  1. GET público devuelve la emisora completa (el front decide qué mostrar).
 *  2. PUT exige sesión válida y ser dueño o SUPER_ADMIN.
 *  3. El cuerpo pasa por `stationUpdateSchema`: Zod descarta ownerId, slug,
 *     streamUrl y cualquier campo fuera de la allowlist.
 */
import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { formatZodIssues, stationUpdateSchema } from '../../../shared/schemas/radio'
import type { ThemeConfig } from '../../../shared/types/radio'
import { prisma } from '../db/client'
import { mapStation } from '../db/mapper'
import { HttpError } from '../errors'
import { userFromRequest } from '../plugins/auth'

interface SlugParams {
  slug: string
}

function normalizeSlug(value: string): string {
  return value.trim().toLowerCase()
}

export async function stationRoutes(app: FastifyInstance): Promise<void> {
  /** GET /stations — catálogo público, ordenado como en el mock. */
  app.get('/stations', async () => {
    const rows = await prisma.station.findMany()
    return rows
      .map(mapStation)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  })

  /** GET /stations/:slug — ficha pública de una emisora. */
  app.get<{ Params: SlugParams }>('/stations/:slug', async (request) => {
    const row = await prisma.station.findUnique({ where: { slug: normalizeSlug(request.params.slug) } })
    if (!row) {
      throw new HttpError(404, 'STATION_NOT_FOUND', 'La emisora solicitada no existe.')
    }
    return mapStation(row)
  })

  /** PUT /stations/:slug — solo dueño o SUPER_ADMIN; allowlist de campos. */
  app.put<{ Params: SlugParams }>('/stations/:slug', async (request) => {
    const user = await userFromRequest(request)
    const row = await prisma.station.findUnique({ where: { slug: normalizeSlug(request.params.slug) } })
    if (!row) {
      throw new HttpError(404, 'STATION_NOT_FOUND', 'La emisora solicitada no existe.')
    }

    const canManage = user.role === 'SUPER_ADMIN' || row.ownerId === user.id
    if (!canManage) {
      throw new HttpError(403, 'FORBIDDEN', 'No tienes permisos para administrar esta emisora.')
    }

    const parsed = stationUpdateSchema.safeParse(request.body)
    if (!parsed.success) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'Hay campos inválidos en la configuración de la emisora.', formatZodIssues(parsed.error))
    }

    const data: Prisma.StationUpdateInput = {}
    if (parsed.data.themeConfig) {
      // El editor envía el tema completo, pero el contrato admite parches:
      // se fusiona con el persistido para no perder campos omitidos.
      const current = JSON.parse(row.themeConfig) as ThemeConfig
      data.themeConfig = JSON.stringify({ ...current, ...parsed.data.themeConfig })
    }
    if (parsed.data.sections) {
      data.sections = JSON.stringify(parsed.data.sections)
    }

    const updated = await prisma.station.update({ where: { id: row.id }, data })
    return mapStation(updated)
  })
}
