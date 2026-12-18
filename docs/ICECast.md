# Conectar Docker + Icecast

Este stack levanta un Icecast local con **dos mountpoints** (`/hermano` y `/darwin`) y un cliente fuente que emite audio de prueba con metadata rotativa. El front ya sabe leer `status-json.xsl`, así que solo hay que apuntar las URLs.

## 1. Arranque

```bash
# Si `docker` no se reconoce en tu terminal, añade al PATH:
#   C:\Program Files\Docker\Docker\resources\bin
# y abre Docker Desktop una vez (la CLI necesita el daemon corriendo).

npm run icecast:up        # docker compose up -d --build
npm run icecast:logs      # ver los "ahora suena:" y posibles errores
```

Comprueba que responde:

```bash
curl http://localhost:8000/status-json.xsl
```

Debe mostrar `"source"` con `listenurl` terminado en `/hermano` y `/darwin`.

## 2. Apuntar la base de datos a Icecast

```bash
npm run db:use-icecast
```

Eso cambia `streamUrl` a `http://localhost:8000/<mountpoint>` y guarda `statusUrl = http://localhost:8000/status-json.xsl` en las dos emisoras. No recrea la base: respeta temas y secciones ya guardados.

Para volver a los streams SomaFM de demostración:

```bash
npm run db:use-demo
```

## 3. Front contra la API real

`.env.local` ya trae:

```env
VITE_API_URL=http://localhost:3000
```

Con `VITE_API_URL` el cliente deja de usar el mock y lee las emisoras desde Fastify, que es donde `db:use-icecast` escribió las URLs. Reinicia `npm run dev` si ya estaba abierto.

No fijamos `VITE_ICECAST_STATUS_URL`: es un fallback global que, si Icecast no está levantado, provoca errores de CORS en consola. Cada emisora ya guarda su `statusUrl` propio cuando corres `db:use-icecast`. Puedes usarlo igualmente si prefieres no tocar la BD (está documentado en `.env.example`).

Arranca la API si no está corriendo:

```bash
npm run dev:api
```

## 4. Verificación en el navegador

1. `http://localhost:5173/hermano` → el reproductor debe conectar y el "ahora suena" debe cambiar cada 30 s.
2. `http://localhost:5173/darwin` → lo mismo con su mountpoint.
3. En la pestaña Network: `GET http://localhost:8000/status-json.xsl` → 200 con CORS.

Si el metadata sale como **simulado** en la UI, significa que el fetch al status falló. Causas típicas:

- Icecast no arrancó (revisa `npm run icecast:logs`).
- El daemon de Docker no está corriendo.
- `statusUrl` en la BD no coincide con el puerto publicado.

El composable `useIcecast` cae al modo simulado automáticamente, así que la UI nunca se rompe; pero para ver datos reales hay que corregir la causa.

## Cómo encaja con el código existente

| Pieza | Archivo | Rol |
|---|---|---|
| Servidor | `docker/icecast/icecast.xml` | Define passwords, `<hostname>localhost</hostname>` y CORS. El `listenurl` resultante coincide con `station.mountpoint`. |
| Compose | `docker-compose.yml` | Publica el puerto 8000 y pasa las credenciales al fuente. |
| Cliente fuente | `docker/source-client/source-client.mjs` | ffmpeg publica el audio; `GET /admin/metadata?...&mode=updinfo&song=...` rota el título. |
| Audio | `useIcecast.ts` | Parsea `title` como `Artista - Tema` y construye el historial. |
| URL del stream | `playerStore.ts` | Usa `station.streamUrl` directamente en el `<audio>`. |
| URLs en BD | `backend/prisma/use-stream.ts` | Alterna entre Icecast y los streams demo. |

## Cambiar las contraseñas

Están en **tres** sitios y deben coincidir:

1. `docker/icecast/icecast.xml` → `<source-password>` y `<admin-password>`.
2. `docker-compose.yml` → `SOURCE_PASSWORD` y `ADMIN_PASSWORD`.
3. `.env.example` → solo documentación.

Tras cambiarlas: `npm run icecast:down && npm run icecast:up`.

## Bajar el stack

```bash
npm run icecast:down
npm run db:use-demo      # opcional: devuelve los streams SomaFM
```
