import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const tracks = await prisma.track.findMany({ where: { station: { slug: 'darwin' } } })
  console.log(JSON.stringify(tracks, null, 2))
  await prisma.$disconnect()
}

main().catch(e => { console.error(e); process.exit(1) })
