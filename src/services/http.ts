/**
 * Cliente HTTP basado en Fetch API con:
 *  - Interceptor de solicitud: adjunta `Authorization: Bearer <jwt>`.
 *  - Interceptor de respuesta: notifica 401 para cerrar la sesión.
 *  - Reintentos automáticos con backoff exponencial + jitter ante errores de
 *    red, timeouts y respuestas 408 / 425 / 429 / 5xx (respeta Retry-After).
 *  - Transporte intercambiable: `fetchTransport` (API real) o `mockTransport`
 *    (backend en memoria). Ambos pasan por el mismo pipeline.
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export type QueryValue = string | number | boolean | null | undefined

export interface TransportRequest {
  method: HttpMethod
  /** Ruta relativa a la baseUrl (p. ej. "/stations/hermano") o URL absoluta. */
  url: string
  headers: Record<string, string>
  body?: string
  signal?: AbortSignal
}

export interface TransportResponse {
  status: number
  headers: Record<string, string>
  body: string
}

export type HttpTransport = (request: TransportRequest) => Promise<TransportResponse>

export interface RequestOptions {
  method?: HttpMethod
  body?: unknown
  query?: Record<string, QueryValue>
  headers?: Record<string, string>
  /** Adjunta el token JWT de la sesión (true por defecto). */
  auth?: boolean
  /** Reintentos adicionales ante fallos recuperables (por defecto 2). */
  retries?: number
  retryDelayMs?: number
  timeoutMs?: number
  signal?: AbortSignal
}

export interface HttpConfig {
  baseUrl: string
  transport: HttpTransport | Promise<HttpTransport>
  getToken: () => string | null | Promise<string | null>
  onUnauthorized?: () => void | Promise<void>
  defaultRetries: number
  retryDelayMs: number
  timeoutMs: number
}

export interface ApiErrorInit {
  status: number
  code: string
  details?: unknown
  retryable?: boolean
  cause?: unknown
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown
  readonly retryable: boolean

  constructor(message: string, init: ApiErrorInit) {
    super(message, init.cause !== undefined ? { cause: init.cause } : undefined)
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code
    this.details = init.details
    this.retryable = init.retryable ?? false
  }

  static isApiError(error: unknown): error is ApiError {
    return error instanceof ApiError
  }

  static from(error: unknown): ApiError {
    if (error instanceof ApiError) return error
    if (error instanceof DOMException && error.name === 'AbortError') {
      return new ApiError('La solicitud fue cancelada.', {
        status: 0,
        code: 'ABORTED',
        retryable: false,
        cause: error,
      })
    }
    return new ApiError('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', {
      status: 0,
      code: 'NETWORK_ERROR',
      retryable: true,
      cause: error,
    })
  }
}

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])

const STATUS_MESSAGES: Record<number, string> = {
  400: 'La solicitud no es válida.',
  401: 'Tu sesión ha caducado o las credenciales no son correctas.',
  403: 'No tienes permisos para realizar esta acción.',
  404: 'El recurso solicitado no existe.',
  409: 'La operación entra en conflicto con el estado actual.',
  422: 'Algunos campos no son válidos.',
  429: 'Demasiadas solicitudes. Inténtalo de nuevo en unos segundos.',
  500: 'Error interno del servidor.',
  502: 'El servidor no está disponible temporalmente.',
  503: 'El servicio no está disponible temporalmente.',
  504: 'El servidor tardó demasiado en responder.',
}

/** Transporte real contra la API usando Fetch API. */
export const fetchTransport: HttpTransport = async ({ method, url, headers, body, signal }) => {
  const response = await fetch(url, { method, headers, body, signal })
  const responseHeaders: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    responseHeaders[key.toLowerCase()] = value
  })
  return { status: response.status, headers: responseHeaders, body: await response.text() }
}

const config: HttpConfig = {
  baseUrl: '',
  transport: fetchTransport,
  getToken: () => null,
  onUnauthorized: undefined,
  defaultRetries: 2,
  retryDelayMs: 350,
  timeoutMs: 12_000,
}

/** Indica si se debe usar mock (true) o API real (false). Se evalúa en cada request. */
let useMockResolver: (() => boolean) | null = null
let mockTransportGetter: (() => Promise<HttpTransport>) | null = null

export function setUseMockResolver(fn: () => boolean): void {
  useMockResolver = fn
}

async function getMockTransport(): Promise<HttpTransport> {
  if (!mockTransportGetter) {
    mockTransportGetter = () => import('./mockBackend').then(m => m.mockTransport)
  }
  return mockTransportGetter()
}

function getActiveTransport(): Promise<HttpTransport> {
  if (useMockResolver && useMockResolver()) {
    return getMockTransport()
  }
  return Promise.resolve(fetchTransport)
}

/** Actualiza la configuración global del cliente (se llama una vez en api.ts / main.ts). */
export function configureHttp(patch: Partial<HttpConfig>): void {
  Object.assign(config, patch)
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const base = config.baseUrl.replace(/\/+$/, '')
  const isAbsolute = /^https?:\/\//i.test(path)
  let url = isAbsolute ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`
  if (query) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) params.append(key, String(value))
    }
    const qs = params.toString()
    if (qs) url += `${url.includes('?') ? '&' : '?'}${qs}`
  }
  return url
}

function abortedError(): ApiError {
  return new ApiError('La solicitud fue cancelada.', { status: 0, code: 'ABORTED', retryable: false })
}

function parseBody<T>(body: string): T {
  const trimmed = body.trim()
  if (!trimmed) return undefined as T
  try {
    return JSON.parse(trimmed) as T
  } catch {
    // Respuestas no JSON (texto plano, HTML de un proxy…) se devuelven tal cual.
    return trimmed as unknown as T
  }
}

function buildErrorFromResponse(response: TransportResponse): ApiError {
  const fallbackMessage = STATUS_MESSAGES[response.status] ?? `La solicitud falló con el código ${response.status}.`
  const retryable = RETRYABLE_STATUS.has(response.status)
  try {
    const parsed: unknown = JSON.parse(response.body)
    if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
      const error = (parsed as { error?: unknown }).error
      if (typeof error === 'object' && error !== null) {
        const { code, message, details } = error as { code?: unknown; message?: unknown; details?: unknown }
        return new ApiError(typeof message === 'string' && message ? message : fallbackMessage, {
          status: response.status,
          code: typeof code === 'string' ? code : `HTTP_${response.status}`,
          details,
          retryable,
        })
      }
      if (typeof error === 'string' && error) {
        return new ApiError(error, { status: response.status, code: `HTTP_${response.status}`, retryable })
      }
    }
  } catch {
    // El cuerpo de error no es JSON: se usa el mensaje por defecto del status.
  }
  return new ApiError(fallbackMessage, { status: response.status, code: `HTTP_${response.status}`, retryable })
}

async function runWithTimeout(
  transport: HttpTransport | Promise<HttpTransport>,
  request: TransportRequest,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<TransportResponse> {
  const resolvedTransport = await transport
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onExternalAbort = () => controller.abort()
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort()
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }
  try {
    return await resolvedTransport({ ...request, signal: controller.signal })
  } catch (error) {
    if (externalSignal?.aborted) throw abortedError()
    if (timedOut) {
      throw new ApiError(`El servidor tardó más de ${Math.round(timeoutMs / 1000)} s en responder.`, {
        status: 0,
        code: 'TIMEOUT',
        retryable: true,
        cause: error,
      })
    }
    throw error
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

function computeRetryDelay(attempt: number, baseDelayMs: number, retryAfterHeader?: string): number {
  const MAX_DELAY = 15_000
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader)
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_DELAY)
    const date = Date.parse(retryAfterHeader)
    if (!Number.isNaN(date)) return Math.min(Math.max(0, date - Date.now()), MAX_DELAY)
  }
  const exponential = baseDelayMs * 2 ** attempt
  const jitter = Math.random() * baseDelayMs * 0.35
  return Math.round(Math.min(exponential + jitter, MAX_DELAY))
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortedError())
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortedError())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Ejecuta una solicitud aplicando interceptores, timeouts y reintentos. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'
  const url = buildUrl(path, options.query)
  const maxRetries = Math.max(0, options.retries ?? config.defaultRetries)
  const baseDelay = Math.max(0, options.retryDelayMs ?? config.retryDelayMs)
  let lastError: ApiError | null = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) throw abortedError()

    const headers: Record<string, string> = { Accept: 'application/json', ...options.headers }
    let body: string | undefined
    if (options.body !== undefined && options.body !== null) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(options.body)
    }

    // Interceptor de solicitud: adjunta el JWT de la sesión activa.
    const tokenResult = options.auth === false ? null : config.getToken()
    const token = tokenResult instanceof Promise ? await tokenResult : tokenResult
    if (token) headers.Authorization = `Bearer ${token}`

    let retryAfter: string | undefined
    try {
      const transport = await getActiveTransport()
      const response = await runWithTimeout(
        transport,
        { method, url, headers, body },
        options.timeoutMs ?? config.timeoutMs,
        options.signal,
      )

      if (response.status >= 200 && response.status < 300) {
        return parseBody<T>(response.body)
      }

      const error = buildErrorFromResponse(response)
      retryAfter = response.headers['retry-after']

      // Interceptor de respuesta: 401 en rutas autenticadas → cerrar sesión.
      if (response.status === 401 && options.auth !== false) {
        const unauthResult = config.onUnauthorized?.()
        if (unauthResult instanceof Promise) await unauthResult
      }

      lastError = error
      if (!error.retryable) throw error
    } catch (caught) {
      const error = ApiError.from(caught)
      lastError = error
      if (!error.retryable) throw error
    }

    if (attempt < maxRetries) {
      const delay = computeRetryDelay(attempt, baseDelay, retryAfter)
      await wait(delay, options.signal)
    }
  }

  throw (
    lastError ??
    new ApiError('No se pudo completar la solicitud.', { status: 0, code: 'UNKNOWN', retryable: false })
  )
}

type ShortOptions = Omit<RequestOptions, 'method' | 'body'>

export const http = {
  request,
  get: <T>(path: string, options?: ShortOptions) => request<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: ShortOptions) =>
    request<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: ShortOptions) =>
    request<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: ShortOptions) =>
    request<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: ShortOptions) => request<T>(path, { ...options, method: 'DELETE' }),
}
