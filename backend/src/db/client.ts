import { PrismaClient } from '@prisma/client'

/**
 * Cliente único de Prisma. En tests (NODE_ENV=test) apunta a `test.db`, una
 * copia aislada de la base de desarrollo, para no alterar los datos reales.
 * Fuera de tests no pasamos opciones y Prisma usa la URL del schema (dev.db).
 */
const testOverride =
  process.env.NODE_ENV === 'test'
    ? { datasources: { db: { url: 'file:./test.db' } } }
    : undefined

export const prisma = new PrismaClient(testOverride)
