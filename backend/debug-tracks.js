const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const darwinTracks = await prisma.track.findMany({
    where: { stationId: 'stn_darwin' },
    select: { id: true, title: true, artist: true, duration: true, filePath: true, createdAt: true }
  });
  console.log(JSON.stringify(darwinTracks, null, 2));
  
  const hermanoTracks = await prisma.track.findMany({
    where: { stationId: 'stn_hermano' },
    select: { id: true, title: true, artist: true, duration: true, filePath: true, createdAt: true }
  });
  console.log(JSON.stringify(hermanoTracks, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());