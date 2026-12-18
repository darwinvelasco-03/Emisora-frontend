import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const darwinStation = await prisma.station.findUnique({ where: { slug: 'darwin' } })
  console.log('Darwin station ID:', darwinStation?.id)
  
  const darwinTracks = await prisma.track.findMany({ where: { stationId: darwinStation?.id } })
  console.log('Darwin tracks count:', darwinTracks.length)
  console.log('Darwin tracks:', JSON.stringify(darwinTracks.map(t => ({ id: t.id, title: t.title, filePath: t.filePath })), null, 2))
  
  const darwinPlaylist = await prisma.playlist.findUnique({ 
    where: { stationId: darwinStation?.id },
    include: { tracks: { include: { track: true }, orderBy: { position: 'asc' } } }
  })
  console.log('Darwin playlist:', JSON.stringify(darwinPlaylist, null, 2))
}
main().catch(console.error)