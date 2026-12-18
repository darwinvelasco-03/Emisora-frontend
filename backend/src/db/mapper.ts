/**
 * Traduce filas de Prisma a los tipos del dominio compartido.
 * Los campos JSON se guardan como texto en SQLite y se parsean aquí.
 */
import type { Station as StationRow, User as UserRow } from '@prisma/client'
import type {
  BioContent,
  SectionConfig,
  ServiceItem,
  ScheduleItem,
  Station,
  ThemeConfig,
  User,
  UserRole,
} from '../../../shared/types/radio'

function parseJson<T>(raw: string, field: string): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    throw new Error(`El campo ${field} de la emisora no contiene JSON válido.`)
  }
}

export function mapUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as UserRole,
    avatarUrl: row.avatarUrl ?? null,
  }
}

export function mapStation(row: StationRow): Station {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    ownerId: row.ownerId,
    streamUrl: row.streamUrl,
    mountpoint: row.mountpoint,
    statusUrl: row.statusUrl ?? null,
    themeConfig: parseJson<ThemeConfig>(row.themeConfig, 'themeConfig'),
    sections: parseJson<SectionConfig[]>(row.sections, 'sections'),
    services: parseJson<ServiceItem[]>(row.services, 'services'),
    bio: parseJson<BioContent>(row.bio, 'bio'),
    schedule: parseJson<ScheduleItem[]>(row.schedule, 'schedule'),
    city: row.city ?? undefined,
    timezone: row.timezone ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
