import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const darwinTracks = await prisma.track.findMany({
    where: { stationId: 'stn_darwin' },
    select: { id: true, title: true, artist: true, duration: true, filePath: true, uploadedAt: true, mimeType: true, size: true }
  });
  console.log('Darwin tracks:', JSON.stringify(darwinTracks, null, 2));
  
  const hermanoTracks = await prisma.track.findMany({
    where: { stationId: 'stn_hermano' },
    select: { id: true, title: true, artist: true, duration: true, filePath: true, uploadedAt: true, mimeType: true, size: true }
  });
  console.log('Hermano tracks:', JSON.stringify(hermanoTracks, null, 2));
  
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });