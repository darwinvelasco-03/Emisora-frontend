import type { FastifyInstance } from 'fastify'
import type { InjectPayload, Response as InjectResponse } from 'light-my-request'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { seedDatabase } from '../prisma/seed'
import { buildApp } from '../src/app'
import { prisma } from '../src/db/client'

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApp()
})

afterAll(async () => {
  await app.close()
  await prisma.$disconnect()
})

/** Cada test arranca con la base exactamente igual que tras `db:seed`. */
beforeEach(async () => {
  // Borrar en orden correcto por foreign keys
  await prisma.playlistTrack.deleteMany()
  await prisma.track.deleteMany()
  await prisma.playlist.deleteMany()
  await prisma.station.deleteMany()
  await prisma.user.deleteMany()
  await seedDatabase(prisma)
})

type Method = 'GET' | 'POST' | 'PUT'

interface CallOptions {
  token?: string
  payload?: unknown
}

async function call(method: Method, url: string, options: CallOptions = {}): Promise<InjectResponse> {
  return app.inject({
    method,
    url,
    payload: options.payload as InjectPayload | undefined,
    headers: options.token ? { authorization: `Bearer ${options.token}` } : {},
  })
}

async function tokenFor(email: string, password: string): Promise<string> {
  const response = await call('POST', '/auth/login', { payload: { email, password } })
  expect(response.statusCode).toBe(200)
  return (response.json() as { token: string }).token
}

interface ApiErrorBody {
  error: { code: string; message: string; details?: Array<{ path: string; message: string }> }
}

describe('autenticación', () => {
  it('hace login y devuelve token JWT junto al usuario público', async () => {
    const response = await call('POST', '/auth/login', {
      payload: { email: 'mateo@hermano.fm', password: 'demo1234' },
    })

    expect(response.statusCode).toBe(200)
    const body = response.json() as { token: string; user: Record<string, unknown> }
    expect(body.token.split('.')).toHaveLength(3)
    expect(body.user).toMatchObject({ id: 'usr_mateo', role: 'USER', email: 'mateo@hermano.fm' })
    expect(body.user).not.toHaveProperty('passwordHash')
  })

  it('rechaza credenciales incorrectas con INVALID_CREDENTIALS', async () => {
    const response = await call('POST', '/auth/login', {
      payload: { email: 'mateo@hermano.fm', password: 'incorrecta' },
    })

    expect(response.statusCode).toBe(401)
    expect((response.json() as ApiErrorBody).error.code).toBe('INVALID_CREDENTIALS')
  })

  it('valida el formato del correo antes de buscar al usuario', async () => {
    const response = await call('POST', '/auth/login', {
      payload: { email: 'no-es-un-correo', password: 'demo1234' },
    })

    expect(response.statusCode).toBe(422)
    const body = response.json() as ApiErrorBody
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(body.error.details?.[0]?.path).toBe('email')
  })

  it('rechaza /auth/me sin token', async () => {
    const response = await call('GET', '/auth/me')

    expect(response.statusCode).toBe(401)
    expect((response.json() as ApiErrorBody).error.code).toBe('UNAUTHENTICATED')
  })

  it('rechaza un token manipulado', async () => {
    const response = await call('GET', '/auth/me', { token: 'eyJhbGciOiJIUzI1NiJ9.falso.falso' })

    expect(response.statusCode).toBe(401)
    expect((response.json() as ApiErrorBody).error.code).toBe('TOKEN_EXPIRED')
  })

  it('devuelve el usuario correcto con un token válido', async () => {
    const token = await tokenFor('admin@emisoras.app', 'admin1234')
    const response = await call('GET', '/auth/me', { token })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ id: 'usr_admin', role: 'SUPER_ADMIN' })
  })
})

describe('catálogo público', () => {
  it('lista las dos emisoras ordenadas por nombre', async () => {
    const response = await call('GET', '/stations')

    expect(response.statusCode).toBe(200)
    const stations = response.json() as Array<{ slug: string }>
    expect(stations.map((station) => station.slug)).toEqual(['darwin', 'hermano'])
  })

  it('devuelve el tema completo de una emisora', async () => {
    const response = await call('GET', '/stations/hermano')

    expect(response.statusCode).toBe(200)
    const station = response.json() as { slug: string; themeConfig: { primary: string } }
    expect(station.slug).toBe('hermano')
    expect(station.themeConfig.primary).toBe('#ff7a1f')
  })

  it('responde 404 con código propio si la emisora no existe', async () => {
    const response = await call('GET', '/stations/no-existe')

    expect(response.statusCode).toBe(404)
    expect((response.json() as ApiErrorBody).error.code).toBe('STATION_NOT_FOUND')
  })
})

describe('aislamiento multi-tenant y allowlist', () => {
  it('exige sesión para actualizar una emisora', async () => {
    const response = await call('PUT', '/stations/hermano', { payload: { themeConfig: {} } })

    expect(response.statusCode).toBe(401)
    expect((response.json() as ApiErrorBody).error.code).toBe('UNAUTHENTICATED')
  })

  it('bloquea a un dueño que intenta editar la emisora de otro', async () => {
    const token = await tokenFor('valeria@darwin.radio', 'demo1234')
    const response = await call('PUT', '/stations/hermano', {
      token,
      payload: { themeConfig: { primary: '#123456' } },
    })

    expect(response.statusCode).toBe(403)
    expect((response.json() as ApiErrorBody).error.code).toBe('FORBIDDEN')
  })

  it('permite al dueño actualizar su tema', async () => {
    const token = await tokenFor('mateo@hermano.fm', 'demo1234')
    const response = await call('PUT', '/stations/hermano', {
      token,
      payload: { themeConfig: { primary: '#112233' } },
    })

    expect(response.statusCode).toBe(200)
    expect((response.json() as { themeConfig: { primary: string } }).themeConfig.primary).toBe('#112233')
  })

  it('descarta campos fuera de la allowlist (ownerId, slug, streamUrl)', async () => {
    const token = await tokenFor('mateo@hermano.fm', 'demo1234')
    const response = await call('PUT', '/stations/hermano', {
      token,
      payload: {
        themeConfig: { primary: '#abcdef' },
        ownerId: 'usr_admin',
        slug: 'emisora-hackeada',
        streamUrl: 'http://ejemplo.malicioso/stream',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: 'stn_hermano',
      slug: 'hermano',
      ownerId: 'usr_mateo',
      streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    })
    expect((response.json() as { themeConfig: { primary: string } }).themeConfig.primary).toBe('#abcdef')
  })

  it('rechaza colores inválidos con detalles por campo', async () => {
    const token = await tokenFor('mateo@hermano.fm', 'demo1234')
    const response = await call('PUT', '/stations/hermano', {
      token,
      payload: { themeConfig: { primary: 'rojo' } },
    })

    expect(response.statusCode).toBe(422)
    const body = response.json() as ApiErrorBody
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(body.error.details?.[0]).toMatchObject({ path: 'themeConfig.primary' })
  })

  it('rechaza secciones duplicadas', async () => {
    const token = await tokenFor('mateo@hermano.fm', 'demo1234')
    const response = await call('PUT', '/stations/hermano', {
      token,
      payload: {
        sections: [
          { id: 'hero', visible: true },
          { id: 'hero', visible: false },
          { id: 'services', visible: true },
          { id: 'bio', visible: true },
          { id: 'schedule', visible: true },
        ],
      },
    })

    expect(response.statusCode).toBe(422)
    expect((response.json() as ApiErrorBody).error.details?.some((d) => d.message.includes('duplicada'))).toBe(true)
  })

  it('rechaza que falte una sección obligatoria', async () => {
    const token = await tokenFor('mateo@hermano.fm', 'demo1234')
    const response = await call('PUT', '/stations/hermano', {
      token,
      payload: {
        sections: [
          { id: 'hero', visible: true },
          { id: 'services', visible: true },
          { id: 'bio', visible: true },
        ],
      },
    })

    expect(response.statusCode).toBe(422)
    expect((response.json() as ApiErrorBody).error.details?.some((d) => d.message.includes('obligatoria'))).toBe(true)
  })

  it('permite a SUPER_ADMIN editar una emisora ajena', async () => {
    const token = await tokenFor('admin@emisoras.app', 'admin1234')
    const response = await call('PUT', '/stations/darwin', {
      token,
      payload: { themeConfig: { radius: 4 } },
    })

    expect(response.statusCode).toBe(200)
    expect((response.json() as { themeConfig: { radius: number } }).themeConfig.radius).toBe(4)
  })

  it('rechaza un token inválido al actualizar', async () => {
    const response = await call('PUT', '/stations/hermano', {
      token: 'token.invalido.aqui',
      payload: { themeConfig: {} },
    })

    expect(response.statusCode).toBe(401)
    expect((response.json() as ApiErrorBody).error.code).toBe('TOKEN_EXPIRED')
  })
})
