/**
 * Fábrica de la aplicación Fastify. Separarla del `server.ts` permite que los
 * tests levanten la app en memoria con `app.inject()` sin abrir un puerto.
 */
import Fastify, { type FastifyInstance } from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import { HttpError } from './errors'
import { authRoutes } from './routes/auth'
import { stationRoutes } from './routes/stations'
import { musicRoutes } from './routes/music'

/** Orígenes permitidos en desarrollo: el front de Vite en cualquier puerto local. */
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: true })

  await app.register(cors, {
    origin: LOCAL_ORIGIN,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  })

  await app.register(multipart, {
    limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
  })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.status(error.status).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      })
    }

    const failure = (error instanceof Error ? error : new Error(String(error))) as Error & { statusCode?: number }
    const status = failure.statusCode && failure.statusCode >= 400 && failure.statusCode < 500 ? failure.statusCode : 500
    if (status >= 500) request.log.error(failure)

    return reply.status(status).send({
      error: {
        code: status === 404 ? 'NOT_FOUND' : status === 400 ? 'VALIDATION_ERROR' : `HTTP_${status}`,
        message: status >= 500 ? 'Error interno del servidor.' : failure.message,
      },
    })
  })

  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: `No existe el recurso ${request.method} ${request.url}.`,
      },
    }),
  )

  app.get('/health', async () => ({ status: 'ok' }))

  await app.register(authRoutes)
  await app.register(stationRoutes)
  await app.register(musicRoutes)

  return app
}
