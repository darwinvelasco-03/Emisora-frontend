# Cliente fuente con Node.js + ffmpeg: lee playlist de la API y reproduce en bucle.
# Multi-tenant: un contenedor por estación.
FROM node:22-alpine

RUN apk add --no-cache ffmpeg python3

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev 2>/dev/null || npm install --omit=dev
COPY source-client.mjs ./

ENV ICECAST_HOST=icecast \
    ICECAST_PORT=8000 \
    SOURCE_PASSWORD=source-dev-pass \
    ADMIN_USER=admin \
    ADMIN_PASSWORD=admin-dev-pass \
    STATION_ID= \
    STATION_SLUG= \
    MOUNTPOINT= \
    MEDIA_ROOT=/media \
    API_URL=http://host.docker.internal:3000 \
    ROTATE_MS=30000

CMD ["node", "source-client.mjs"]