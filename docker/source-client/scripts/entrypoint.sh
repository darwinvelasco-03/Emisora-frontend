#!/bin/bash
set -euo pipefail

# Entrypoint para Liquidsoap source-client multi-tenant
# Lee variables de entorno y genera configuración Liquidsoap dinámicamente

# Variables requeridas
: "${ICECAST_HOST:?ICECAST_HOST requerido}"
: "${ICECAST_PORT:?ICECAST_PORT requerido}"
: "${SOURCE_PASSWORD:?SOURCE_PASSWORD requerido}"
: "${STATION_ID:?STATION_ID requerido}"
: "${STATION_SLUG:?STATION_SLUG requerido}"
: "${MOUNTPOINT:?MOUNTPOINT requerido}"
: "${MEDIA_ROOT:=/media}"

# Configuración Liquidsoap
cat > /app/liquidsoap/station.liq <<'LIQ'
#!/usr/bin/liquidsoap -v

# ─── Configuración desde variables de entorno ───
set("log.file.path", "/tmp/liquidsoap.log")
set("log.stdout", true)
set("log.level", 3)

# Configuración Icecast
icecast_host = "#{ENV["ICECAST_HOST"]}"
icecast_port = #{ENV["ICECAST_PORT"]}
source_pass  = "#{ENV["SOURCE_PASSWORD"]}"
mount_point  = "#{ENV["MOUNTPOINT"]}"
station_id   = "#{ENV["STATION_ID"]}"
media_root   = "#{ENV["MEDIA_ROOT"]}"

# ─── Función para leer playlist desde API ───
# Liquidsoap puede llamar a un script externo para obtener la lista de tracks
# Usamos un script Python que consulta la API del backend

def fetch_playlist() =
  # Llama al script Python que devuelve líneas: /ruta/archivo.mp3|Artista - Título|duración
  process.read.lines("/app/scripts/fetch_playlist.py")
end

# ─── Fuente principal: playlist dinámica ───
# request.dynamic permite recargar la playlist sin reiniciar Liquidsoap
playlist_src = request.dynamic(
  { fetch_playlist },
  # Si falla la fetch, reintenta cada 30s
  retry_delay = 30.,
  # Timeout de la fetch
  timeout = 10.
)

# ─── Procesamiento de cada track ───
# Cada línea: /ruta/archivo.mp3|Artista - Título|duración
def process_track(line) =
  # Parsear: archivo|metadata|duración
  parts = string.split(separator = "|", line)
  file = list.nth(parts, 0)
  meta = list.nth(parts, 1)
  dur = list.nth(parts, 2)

  # Cargar archivo de audio
  src = mksafe(single(file))

  # Añadir metadata desde el nombre
  # meta = "Artista - Título"
  parts_meta = string.split(separator = " - ", meta)
  artist = if list.length(parts_meta) >= 2 then list.nth(parts_meta, 0) else "Desconocido" end
  title  = if list.length(parts_meta) >= 2 then list.nth(parts_meta, 1) else list.nth(parts_meta, 0) end

  # Aplicar metadata
  src = metadata.override([("artist", artist), ("title", title)], src)

  # Normalizar audio: ganar, resample, etc.
  src = normalize(src)
  src = mksafe(src)

  src
end

# Aplicar procesamiento a cada track de la playlist
processed = map(process_track, playlist_src)

# Crossfade suave entre tracks (5 segundos)
crossfaded = crossfade(start_next = 5., fade_out = 3., fade_in = 2., processed)

# Normalización final
final = normalize(crossfaded)

# ─── Salida a Icecast ───
output.icecast(
  %mp3(bitrate = 128, samplerate = 44100, stereo = true),
  host = icecast_host,
  port = icecast_port,
  password = source_pass,
  mount = mount_point,
  name = "Radio #{ENV["STATION_SLUG"]}",
  description = "Radio multi-tenant",
  genre = "Variado",
  url = "http://localhost:5173/#{ENV["STATION_SLUG"]}",
  public = false,
  final
)

# ─── Telnet para control en vivo ───
server.telnet(port = 1234)
LIQ

# Generar script Python para fetch de playlist
cat > /app/scripts/fetch_playlist.py <<'PYEOF'
#!/usr/bin/env python3
import os
import sys
import requests
import json

API_URL = os.getenv("API_URL", "http://host.docker.internal:3000")
STATION_ID = os.getenv("STATION_ID")
MOUNTPOINT = os.getenv("MOUNTPOINT")
MEDIA_ROOT = os.getenv("MEDIA_ROOT", "/media")

if not STATION_ID:
    print("STATION_ID no configurado", file=sys.stderr)
    sys.exit(1)

# Consultar playlist al backend
url = f"{API_URL}/stations/{STATION_ID}/playlist"
try:
    resp = requests.get(url, timeout=10)
    resp.raise_for_status()
    data = resp.json()
except Exception as e:
    print(f"Error fetching playlist: {e}", file=sys.stderr)
    sys.exit(1)

tracks = data.get("tracks", [])
if not tracks:
    print("No tracks in playlist", file=sys.stderr)
    # Salida vacía = Liquidsoap espera 30s y reintenta
    sys.exit(0)

for item in tracks:
    track = item.get("track") or item
    file_path = os.path.join(MEDIA_ROOT, track["filePath"])
    artist = track.get("artist", "Desconocido")
    title = track.get("title", "Sin título")
    duration = track.get("duration", 0)
    meta = f"{artist} - {title}"
    # Formato: archivo|metadata|duración
    print(f"{file_path}|{meta}|{duration}")

PYEOF

chmod +x /app/scripts/fetch_playlist.py

# Verificar que el script Python funciona
python3 /app/scripts/fetch_playlist.py || echo "Primer fetch falló, Liquidsoap reintentará"

# Ejecutar Liquidsoap
exec liquidsoap /app/liquidsoap/station.liq