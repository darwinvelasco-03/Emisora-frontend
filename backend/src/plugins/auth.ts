/**
 * Sesión con JWT HS256 usando `jose` (Web Crypto, sin dependencias nativas).
 *
 * El payload coincide con `JwtPayload` del front: sub, email, role, name,
 * iat y exp. El usuario se recupera de la base en cada petición protegida,
 * así un token de un usuario eliminado deja de ser válido al instante.
 */
import type { FastifyRequest } from 'fastify'
import { SignJWT, jwtVerify } from 'jose'
import type { User } from '../../../shared/types/radio'
import { HttpError } from '../errors'
import { prisma } from '../db/client'
import { mapUser } from '../db/mapper'

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'emisora-dev-secret-cambiar-en-produccion',
)
const TOKEN_TTL_SECONDS = 60 * 60 * 8
const BEARER_PREFIX = 'Bearer '

export async function signToken(user: User): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({ email: user.email, role: user.role, name: user.name })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setIssuedAt(now)
    .setExpirationTime(now + TOKEN_TTL_SECONDS)
    .sign(secret)
}

export async function userFromRequest(request: FastifyRequest): Promise<User> {
  const header = request.headers.authorization
  if (!header || !header.startsWith(BEARER_PREFIX)) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Debes iniciar sesión para realizar esta acción.')
  }

  let subject: string
  try {
    const { payload } = await jwtVerify(header.slice(BEARER_PREFIX.length).trim(), secret, {
      algorithms: ['HS256'],
    })
    if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
      throw new Error('El token no tiene un sujeto válido.')
    }
    subject = payload.sub
  } catch {
    throw new HttpError(401, 'TOKEN_EXPIRED', 'Tu sesión ha caducado. Vuelve a iniciar sesión.')
  }

  const row = await prisma.user.findUnique({ where: { id: subject } })
  if (!row) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'La sesión ya no es válida.')
  }
  return mapUser(row)
}
