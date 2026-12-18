import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const hermanoStation = await prisma.station.findUnique({ where: { slug: 'hermano' } })
  console.log('Hermano station ID:', hermanoStation?.id)
  
  const hermanoTracks = await prisma.track.findMany({ where: { stationId: hermanoStation?.id } })
  console.log('Hermano tracks count:', hermanoTracks.length)
  console.log('Hermano tracks:', JSON.stringify(hermanoTracks.map(t => ({ id: t.id, title: t.title, filePath: t.filePath, duration: t.duration })), null, 2))
  
  const hermanoPlaylist = await prisma.playlist.findUnique({ 
    where: { stationId: hermanoStation?.id },
    include: { tracks: { include: { track: true }, orderBy: { position: 'asc' } } }
  })
  console.log('Hermano playlist tracks:', hermanoPlaylist?.tracks.length || 0)
}
main().catch(console.error)