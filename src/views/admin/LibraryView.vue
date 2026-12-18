<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { LoaderCircle, Music2, Plus, Trash2, Upload, RefreshCw } from 'lucide-vue-next'
import { useStationStore, normalizeStationSlug } from '@/stores/stationStore'
import { useMusicLibraryStore } from '@/stores/musicLibraryStore'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/composables/useToast'

const props = defineProps<{ stationSlug?: string }>()
const route = useRoute()
const stationStore = useStationStore()
const libraryStore = useMusicLibraryStore()
const auth = useAuthStore()
const { showSuccess, showError } = useToast()

const slug = computed(() => normalizeStationSlug(props.stationSlug || String(route.params.stationSlug ?? '')))
const station = computed(() => stationStore.bySlug[slug.value] ?? null)
const tracks = computed(() => libraryStore.getTracks(slug.value))
const isLoading = computed(() => stationStore.isLoadingStation(slug.value) || libraryStore.isTracksLoading(slug.value))

const file = ref<File | null>(null)
const title = ref('')
const artist = ref('')
const duration = ref<number>(180)
const isUploading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

async function refresh() {
  if (!slug.value) return
  await stationStore.loadStation(slug.value)
  await libraryStore.loadTracks(slug.value).catch((e) => showError(e instanceof Error ? e.message : 'No se pudo cargar la biblioteca'))
}

watch(slug, () => { void refresh() }, { immediate: true })

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const selected = input.files?.[0] ?? null
  file.value = selected
  if (selected) {
    if (!title.value) title.value = selected.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
    // try to read duration from audio element
    const url = URL.createObjectURL(selected)
    const audio = new Audio()
    audio.preload = 'metadata'
    audio.src = url
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        duration.value = Math.round(audio.duration)
      }
      URL.revokeObjectURL(url)
    }
    audio.onerror = () => URL.revokeObjectURL(url)
  }
}

async function upload() {
  if (!file.value) { showError('Selecciona un archivo de audio.'); return }
  if (!title.value.trim() || !artist.value.trim()) { showError('Título y artista son obligatorios.'); return }
  isUploading.value = true
  try {
    await libraryStore.uploadTrack(
      slug.value,
      file.value,
      { title: title.value.trim(), artist: artist.value.trim(), duration: Number(duration.value) || 0 },
      auth.token,
    )
    showSuccess('Track subido y agregado a la playlist.')
    title.value = ''
    artist.value = ''
    duration.value = 180
    file.value = null
    if (fileInput.value) fileInput.value.value = ''
  } catch (e) {
    showError(e instanceof Error ? e.message : 'Error al subir el track')
  } finally {
    isUploading.value = false
  }
}

async function removeTrack(trackId: string) {
  if (!confirm('¿Eliminar este track de la biblioteca?')) return
  try {
    await libraryStore.deleteTrack(slug.value, trackId)
    showSuccess('Track eliminado.')
  } catch (e) {
    showError(e instanceof Error ? e.message : 'Error al eliminar el track')
  }
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${String(rem).padStart(2, '0')}`
}

function formatSize(bytes: number): string {
  if (!bytes) return '0 B'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
</script>

<template>
  <div class="min-h-screen bg-bg text-ink p-4 md:p-6">
    <div class="mx-auto max-w-5xl space-y-6">
      <div class="flex items-center justify-between gap-4">
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Biblioteca musical</p>
          <h1 class="font-heading text-2xl font-bold text-ink">{{ station?.name || slug }}</h1>
          <p class="text-sm text-muted mt-1">Sube tracks a la biblioteca de esta emisora. Los tracks subidos se agregan a la playlist automáticamente.</p>
        </div>
        <button class="inline-flex items-center gap-2 rounded-full border border-line/60 px-4 py-2 text-sm text-ink hover:bg-surface-2" @click="refresh">
          <RefreshCw class="h-4 w-4" /> Actualizar
        </button>
      </div>

      <div v-if="isLoading" class="flex items-center gap-3 text-muted py-10">
        <LoaderCircle class="h-5 w-5 animate-spin" />
        <span>Cargando biblioteca…</span>
      </div>

      <div v-else class="grid gap-6 lg:grid-cols-[380px_1fr]">
        <!-- Upload form -->
        <section class="rounded-[1.5rem] border border-line/60 bg-surface-1 p-5 shadow-soft">
          <div class="flex items-center gap-2 mb-4">
            <span class="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary"><Upload class="h-4 w-4" /></span>
            <h2 class="font-heading text-lg font-semibold">Subir track</h2>
          </div>

          <div class="space-y-3">
            <label class="block">
              <span class="text-sm text-muted">Archivo de audio</span>
              <input ref="fileInput" type="file" accept="audio/*" class="mt-1 block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-primary/15 file:px-4 file:py-2 file:text-sm file:font-medium file:text-primary hover:file:bg-primary/25" @change="onFileChange" />
            </label>
            <label class="block">
              <span class="text-sm text-muted">Título</span>
              <input v-model="title" type="text" class="mt-1 w-full rounded-xl border border-line/60 bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-primary" placeholder="Nombre del track" />
            </label>
            <label class="block">
              <span class="text-sm text-muted">Artista</span>
              <input v-model="artist" type="text" class="mt-1 w-full rounded-xl border border-line/60 bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-primary" placeholder="Artista" />
            </label>
            <label class="block">
              <span class="text-sm text-muted">Duración (segundos)</span>
              <input v-model.number="duration" type="number" min="1" class="mt-1 w-full rounded-xl border border-line/60 bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-primary" />
              <span class="text-xs text-muted">Se detecta automáticamente al elegir el archivo.</span>
            </label>

            <button :disabled="isUploading" class="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" @click="upload">
              <LoaderCircle v-if="isUploading" class="h-4 w-4 animate-spin" />
              <Plus v-else class="h-4 w-4" />
              {{ isUploading ? 'Subiendo…' : 'Subir a la biblioteca' }}
            </button>
          </div>
        </section>

        <!-- Track list -->
        <section class="rounded-[1.5rem] border border-line/60 bg-surface-1 p-5 shadow-soft">
          <div class="flex items-center justify-between mb-4">
            <div class="flex items-center gap-2">
              <span class="flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 text-accent"><Music2 class="h-4 w-4" /></span>
              <h2 class="font-heading text-lg font-semibold">Tracks ({{ tracks.length }})</h2>
            </div>
          </div>

          <div v-if="tracks.length === 0" class="rounded-xl border border-dashed border-line/60 p-8 text-center text-muted">
            <Music2 class="mx-auto mb-3 h-8 w-8 opacity-50" />
            <p>No hay tracks en la biblioteca.</p>
            <p class="text-sm">Sube tu primer track usando el formulario.</p>
          </div>

          <ul v-else class="divide-y divide-line/40">
            <li v-for="track in tracks" :key="track.id" class="flex items-center gap-3 py-3">
              <div class="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-surface-2 text-muted">
                <Music2 class="h-4 w-4" />
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-ink">{{ track.title }}</p>
                <p class="truncate text-sm text-muted">{{ track.artist }} · {{ formatTime(track.duration) }} · {{ formatSize(track.size) }}</p>
              </div>
              <span class="hidden sm:inline text-xs text-muted font-mono">{{ track.id.slice(0, 10) }}</span>
              <button class="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-danger/10 hover:text-danger" title="Eliminar" @click="removeTrack(track.id)">
                <Trash2 class="h-4 w-4" />
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>
