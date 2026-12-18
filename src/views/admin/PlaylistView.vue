<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { LoaderCircle, Music2, RefreshCw, ListMusic } from 'lucide-vue-next'
import { useStationStore, normalizeStationSlug } from '@/stores/stationStore'
import { useMusicLibraryStore } from '@/stores/musicLibraryStore'
import { useToast } from '@/composables/useToast'

const props = defineProps<{ stationSlug?: string }>()
const route = useRoute()
const stationStore = useStationStore()
const libraryStore = useMusicLibraryStore()
const { showError } = useToast()

const slug = computed(() => normalizeStationSlug(props.stationSlug || String(route.params.stationSlug ?? '')))
const station = computed(() => stationStore.bySlug[slug.value] ?? null)
const playlist = computed(() => libraryStore.playlistByStation[slug.value])
const isLoading = computed(() => stationStore.isLoadingStation(slug.value))

async function refresh() {
  if (!slug.value) return
  try {
    await stationStore.loadStation(slug.value)
    await libraryStore.loadPlaylist(slug.value)
  } catch (e) {
    showError(e instanceof Error ? e.message : 'Error al cargar la playlist')
  }
}

watch(slug, () => { void refresh() }, { immediate: true })

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${String(rem).padStart(2, '0')}`
}
</script>

<template>
  <div class="min-h-screen bg-bg text-ink p-4 md:p-6">
    <div class="mx-auto max-w-5xl space-y-6">
      <div class="flex items-center justify-between gap-4">
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Programación actual</p>
          <h1 class="font-heading text-2xl font-bold text-ink">{{ station?.name || slug }}</h1>
          <p class="text-sm text-muted mt-1">Orden de reproducción automática para la emisora.</p>
        </div>
        <button class="inline-flex items-center gap-2 rounded-full border border-line/60 px-4 py-2 text-sm text-ink hover:bg-surface-2" @click="refresh">
          <RefreshCw class="h-4 w-4" /> Actualizar
        </button>
      </div>

      <div v-if="isLoading" class="flex items-center gap-3 text-muted py-10">
        <LoaderCircle class="h-5 w-5 animate-spin" />
        <span>Cargando playlist…</span>
      </div>

      <div v-else class="space-y-6">
        <section class="rounded-[1.5rem] border border-line/60 bg-surface-1 p-5 shadow-soft">
          <div class="flex items-center gap-2 mb-6">
            <span class="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary"><ListMusic class="h-4 w-4" /></span>
            <h2 class="font-heading text-lg font-semibold">Cola de reproducción ({{ playlist?.tracks?.length || 0 }})</h2>
          </div>

          <div v-if="!playlist?.tracks?.length" class="rounded-xl border border-dashed border-line/60 p-12 text-center text-muted">
            <Music2 class="mx-auto mb-3 h-10 w-10 opacity-30" />
            <p class="text-lg font-medium">La playlist está vacía</p>
            <p class="text-sm mt-1 max-w-sm mx-auto">Sube tracks en la sección de Biblioteca para que aparezcan aquí y se reproduzcan en la emisora.</p>
            <router-link :to="{ name: 'station-admin-library', params: { stationSlug: slug } }" class="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2 text-sm font-semibold text-white">
              Ir a la Biblioteca
            </router-link>
          </div>

          <ul v-else class="divide-y divide-line/40">
            <li v-for="(track, idx) in playlist.tracks" :key="track.playlistItemId" class="flex items-center gap-4 py-3">
              <span class="w-6 text-right text-xs font-mono text-muted">{{ idx + 1 }}</span>
              <div class="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-surface-2 text-muted">
                <Music2 class="h-4 w-4" />
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-ink">{{ track.title }}</p>
                <p class="truncate text-sm text-muted">{{ track.artist }} · {{ formatTime(track.duration) }}</p>
              </div>
              <div class="text-xs text-muted text-right">
                <p v-if="track.scheduledAt" class="font-mono">{{ new Date(track.scheduledAt).toLocaleTimeString() }}</p>
                <p v-else>En cola</p>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>
