import type { FastifyInstance } from 'fastify'
import { formatZodIssues, loginSchema } from '../../../shared/schemas/radio'
import { prisma } from '../db/client'
import { mapUser } from '../db/mapper'
import { verifyPassword } from '../db/password'
import { HttpError } from '../errors'
import { signToken, userFromRequest } from '../plugins/auth'

export async function authRoutes(app: FastifyInstance): Promise<void> {
  /** POST /auth/login — público: el cliente envía { email, password }. */
  app.post('/auth/login', async (request) => {
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'Revisa los datos de acceso.', formatZodIssues(parsed.error))
    }

    const email = parsed.data.email.toLowerCase()
    const row = await prisma.user.findUnique({ where: { email } })
    if (!row || !(await verifyPassword(parsed.data.password, row.passwordHash))) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.')
    }

    const user = mapUser(row)
    return { token: await signToken(user), user }
  })

  /** GET /auth/me — valida el token y devuelve el usuario actual. */
  app.get('/auth/me', async (request) => userFromRequest(request))
}
