/**
 * Alterna las URLs de stream de las emisoras en la base de datos.
 *
 *   npm run db:use-icecast  -> http://localhost:8000/<mountpoint> + status-json.xsl
 *   npm run db:use-demo      -> vuelve a los streams SomaFM del seed y limpia statusUrl
 *
 * No recrea la base: solo actualiza dos columnas, así que respeta cualquier
 * tema/sección que hayas guardado desde el editor.
 */
import { PrismaClient } from '@prisma/client'
import { seedStations } from '../../shared/seed-data'

const mode = process.argv[2]
if (mode !== 'icecast' && mode !== 'demo') {
  console.error('Uso: tsx backend/prisma/use-stream.ts <icecast|demo>')
  process.exit(1)
}

const STATUS_URL = 'http://localhost:8000/status-json.xsl'
const originalUrls = new Map(seedStations().map((station) => [station.slug, station.streamUrl]))

const prisma = new PrismaClient()
try {
  const stations = await prisma.station.findMany()
  for (const station of stations) {
    const streamUrl =
      mode === 'icecast'
        ? `http://localhost:8000${station.mountpoint}`
        : (originalUrls.get(station.slug) ?? station.streamUrl)

    await prisma.station.update({
      where: { id: station.id },
      data: {
        streamUrl,
        statusUrl: mode === 'icecast' ? STATUS_URL : null,
      },
    })
    console.log(`[${station.slug}] ${streamUrl}`)
  }
} finally {
  await prisma.$disconnect()
}
