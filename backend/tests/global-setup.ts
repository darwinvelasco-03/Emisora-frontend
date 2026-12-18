/**
 * Crea `test.db` a partir de `dev.db` (que ya tiene el esquema aplicado).
 * Se ejecuta una vez, antes de que los workers importen el cliente de Prisma.
 *
 * Vitest exige que un globalSetup exporte `setup`, `teardown` o un default.
 */
import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function setup(): void {
  const prismaDir = fileURLToPath(new URL('../prisma/', import.meta.url))
  copyFileSync(`${prismaDir}dev.db`, `${prismaDir}test.db`)
}
