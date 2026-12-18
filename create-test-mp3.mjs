import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// Crear un MP3 de prueba simple usando ffmpeg en el contenedor source
const cmd = 'docker'
const args = [
  'exec', 'emisora-source-hermano',
  'sh', '-c',
  'ffmpeg -f lavfi -i "sine=frequency=440:duration=10" -c:a libmp3lame -b:a 128k /tmp/test1.mp3 && cp /tmp/test1.mp3 /media/hermano/Test1.mp3'
]

const child = spawn(cmd, args, { stdio: 'inherit' })
child.on('exit', (code) => {
  if (code === 0) {
    console.log('✅ MP3 de prueba creado')
  } else {
    console.error(`❌ Error código ${code}`)
  }
})