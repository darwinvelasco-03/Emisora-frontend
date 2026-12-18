import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Check station
  const station = await prisma.station.findUnique({ where: { slug: 'darwin' } })
  console.log('Station:', station?.id)
  
  // Check tracks with different filters
  const tracks1 = await prisma.track.findMany({ where: { stationId: 'stn_darwin' } })
  console.log('Tracks with stationId=stn_darwin:', tracks1.length)
  
  const tracks2 = await prisma.track.findMany({})
  console.log('All tracks:', tracks2.length)
  
  // Check playlist track
  const playlist = await prisma.playlist.findUnique({ where: { stationId: 'stn_darwin' } })
  console.log('Playlist stationId:', playlist?.stationId)
  
  const playlistTracks = await prisma.playlistTrack.findMany({ where: { playlistId: playlist?.id } })
  console.log('Playlist tracks count:', playlistTracks.length)
}
main().catch(console.error)