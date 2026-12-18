/**
 * Hash de contraseñas con scrypt, incluido en Node (node:crypto).
 * Evitamos argon2 aquí porque es un módulo nativo que requiere compilar en
 * Windows; scrypt es seguro, estándar y no añade dependencias.
 *
 * Formato guardado: `scrypt$<salt hex>$<hash hex>`.
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'

const KEY_LENGTH = 64

function derive(password: string, salt: string, keyLength = KEY_LENGTH): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, (error, derivedKey) => {
      if (error) reject(error)
      else resolve(derivedKey as Buffer)
    })
  })
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const hash = await derive(password, salt)
  return `scrypt$${salt}$${hash.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hexHash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hexHash) return false

  const expected = Buffer.from(hexHash, 'hex')
  if (expected.length === 0) return false

  const actual = await derive(password, salt, expected.length)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}
