/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base de la API real. Si está vacía se usa el backend mock local. */
  readonly VITE_API_URL?: string
  /** Endpoint status-json.xsl de Icecast por defecto (opcional). */
  readonly VITE_ICECAST_STATUS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
