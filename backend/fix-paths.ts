import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Corregir Test3 en Darwin - usar archivo sin UUID
  await prisma.track.updateMany({
    where: { stationId: 'stn_darwin', title: 'Test3', filePath: { contains: '_cd4e9aa8' } },
    data: { filePath: 'darwin/Test3.mp3', duration: 10 }
  })
  
  // Corregir Milo J en Hermano - usar archivo sin UUID  
  await prisma.track.updateMany({
    where: { stationId: 'stn_hermano', title: { contains: 'Milo J' } },
    data: { filePath: 'hermano/Milo J - Niño (Official Video).mp3', duration: 270 }
  })
  
  console.log('Paths updated successfully')
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())