import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const tracks = await prisma.track.findMany({
    where: { stationId: { in: ['stn_darwin', 'stn_hermano'] } }
  })
  console.log(JSON.stringify(tracks.map(t => ({ id: t.id, title: t.title, filePath: t.filePath, duration: t.duration })), null, 2))
}
main().catch(console.error)