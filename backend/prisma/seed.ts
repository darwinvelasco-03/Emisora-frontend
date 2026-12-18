/**
 * Seed idempotente: inserta (o actualiza) los 3 usuarios y las 2 emisoras demo
 * que ya existían en el mock. Las contraseñas se hashean antes de guardarse.
 *
 * `seedDatabase` se exporta para que los tests puedan restaurar un estado
 * conocido. El bloque `main` solo corre cuando se ejecuta como CLI.
 *
 * Ejecutar: npm run db:seed
 */
import { pathToFileURL } from 'node:url'
import { PrismaClient } from '@prisma/client'
import { DEMO_USERS, seedStations } from '../../shared/seed-data'
import { hashPassword } from '../src/db/password'

export async function seedDatabase(client: PrismaClient): Promise<void> {
  for (const user of DEMO_USERS) {
    const data = {
      name: user.name,
      email: user.email.toLowerCase(),
      role: user.role,
      passwordHash: await hashPassword(user.password),
      avatarUrl: user.avatarUrl ?? null,
    }
    await client.user.upsert({
      where: { id: user.id },
      update: data,
      create: { id: user.id, ...data },
    })
  }

  for (const station of seedStations()) {
    const data = {
      name: station.name,
      tagline: station.tagline,
      ownerId: station.ownerId,
      streamUrl: station.streamUrl,
      mountpoint: station.mountpoint,
      statusUrl: station.statusUrl ?? null,
      themeConfig: JSON.stringify(station.themeConfig),
      sections: JSON.stringify(station.sections),
      services: JSON.stringify(station.services),
      bio: JSON.stringify(station.bio),
      schedule: JSON.stringify(station.schedule),
      city: station.city ?? null,
      timezone: station.timezone ?? null,
      createdAt: new Date(station.createdAt),
      updatedAt: new Date(station.updatedAt),
    }
    const upserted = await client.station.upsert({
      where: { id: station.id },
      update: data,
      create: { id: station.id, slug: station.slug, ...data },
    })

    // Crear playlist vacía para la estación si no existe
    await client.playlist.upsert({
      where: { stationId: upserted.id },
      update: {},
      create: {
        id: `pl_${upserted.id}`,
        name: 'Playlist principal',
        stationId: upserted.id,
      },
    })
  }
}

async function main(): Promise<void> {
  const client = new PrismaClient()
  try {
    await seedDatabase(client)
    console.log(`Seed completado: ${DEMO_USERS.length} usuarios, ${seedStations().length} emisoras.`)
  } finally {
    await client.$disconnect()
  }
}

const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(entry).href) {
  main().catch((error: unknown) => {
    console.error('Error al poblar la base de datos:', error)
    process.exitCode = 1
  })
}
