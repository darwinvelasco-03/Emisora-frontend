import type { JwtPayload, UserRole } from '@/types/radio'

/**
 * Utilidades JWT sin dependencias. El backend mock firma con una firma
 * simulada; en producción el token lo emite la API real y aquí solo se
 * decodifica su payload para conocer `sub`, `role` y `exp` en el cliente.
 */

const ROLES: UserRole[] = ['SUPER_ADMIN', 'USER']

function bytesToBinary(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return binary
}

function binaryToBytes(binary: string): Uint8Array {
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function base64UrlEncode(value: string): string {
  const binary = bytesToBinary(new TextEncoder().encode(value))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function base64UrlDecode(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padding = (4 - (normalized.length % 4)) % 4
  const binary = atob(normalized + '='.repeat(padding))
  return new TextDecoder().decode(binaryToBytes(binary))
}

/** Crea un JWT de mentira (alg: none) válido para el backend mock. */
export function createMockJwt(payload: JwtPayload): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'none', typ: 'JWT' }))
  const body = base64UrlEncode(JSON.stringify(payload))
  return `${header}.${body}.mock-signature`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Decodifica y valida la forma del payload. Devuelve null si no es un JWT válido. */
export function decodeJwtPayload(token: string): JwtPayload | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const parsed: unknown = JSON.parse(base64UrlDecode(parts[1]))
    if (!isRecord(parsed)) return null
    const { sub, email, role, name, iat, exp } = parsed
    if (typeof sub !== 'string' || typeof email !== 'string' || typeof name !== 'string') return null
    if (typeof role !== 'string' || !ROLES.includes(role as UserRole)) return null
    if (typeof iat !== 'number' || typeof exp !== 'number') return null
    return { sub, email, role: role as UserRole, name, iat, exp }
  } catch {
    return null
  }
}

/** true si el token no se puede decodificar o ya caducó (con margen de reloj). */
export function isTokenExpired(token: string, skewMs = 5_000): boolean {
  const payload = decodeJwtPayload(token)
  if (!payload) return true
  return payload.exp * 1000 <= Date.now() + skewMs
}
