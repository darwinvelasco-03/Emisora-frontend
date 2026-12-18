import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const s = await p.station.findMany({ select: { slug: true, streamUrl: true, statusUrl: true } })
console.log(JSON.stringify(s, null, 2))
await p.$disconnect()