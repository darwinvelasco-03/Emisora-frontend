import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Update Darwin track Test3 artist from "Desconocido" to proper artist
  await prisma.track.update({
    where: { id: 'trk_8bf956fa-6102-42de-ad88-393d3fe71ae8' },
    data: { artist: 'Test Artist' }
  })
  
  // Verify
  const tracks = await prisma.track.findMany({ where: { station: { slug: 'darwin' } } })
  console.log('Darwin tracks:', JSON.stringify(tracks, null, 2))
  
  // Also check Hermano tracks
  const hermanoTracks = await prisma.track.findMany({ where: { station: { slug: 'hermano' } } })
  console.log('Hermano tracks:', JSON.stringify(hermanoTracks, null, 2))
  
  await prisma.$disconnect()
}

main().catch(e => { console.error(e); process.exit(1) })
