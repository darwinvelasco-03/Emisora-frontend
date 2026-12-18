<script setup lang="ts">
/**
 * Reproductor sticky (footer) conectado al stream Icecast de la emisora.
 *
 *  - El audio y el estado global viven en `playerStore`.
 *  - Los metadatos llegan de `useIcecast(mountpoint)`; el historial se alimenta
 *    en `playerStore.attachMetadata` y se comparte con TrackHistory.
 *  - `embedded` lo incrusta dentro de un contenedor (vista previa del editor).
 *  - `interactive=false` lo convierte en maqueta visual sin audio ni polling.
 *
 *  COMPORTAMIENTO AUDIO:
 *  - Música NO suena al entrar (requiere click en Play)
 *  - Primera interacción (click/tecla) desbloquea audio para futuros plays
 *  - Live indicator: badge "🔴 EN VIVO" cuando source client detecta live
 *  - Ducking: source client baja volumen a 30% cuando hay live, 100% cuando no
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Headphones, LoaderCircle, Pause, Play, Radio, Volume2, VolumeX, Mic } from 'lucide-vue-next'
import Visualizer from '@/components/Visualizer.vue'
import { useIcecast } from '@/composables/useIcecast'
import { usePlayerStore } from '@/stores/playerStore'
import type { Station } from '@/types/radio'

const props = withDefaults(
  defineProps<{
    station: Station
    /** Posiciona el reproductor dentro de un contenedor `relative` en lugar de fijarlo al viewport. */
    embedded?: boolean
    /** false = solo maqueta visual: no reproduce audio ni consulta metadatos. */
    interactive?: boolean
  }>(),
  { embedded: false, interactive: true },
)

const player = usePlayerStore()

const icecast = useIcecast(() => props.station.mountpoint, {
  statusUrl: () => props.station.statusUrl ?? null,
  autoStart: props.interactive,
  intervalMs: 10_000,
  historyLimit: 10,
  initialHistory: 3,
})

// Metadatos del polling → store global (historial + metadata).
watch(
  () => icecast.metadata.value,
  (track) => {
    if (!props.interactive || !track) return
    player.attachMetadata(track)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (props.interactive) player.detachMetadata(props.station.mountpoint)
})

// Unlock audio en primera interacción del usuario (click/tecla)
const audioUnlocked = ref(false)
onMounted(() => {
  if (!props.interactive) return
  const unlock = () => {
    audioUnlocked.value = true
    document.removeEventListener('click', unlock)
    document.removeEventListener('keydown', unlock)
    document.removeEventListener('touchstart', unlock)
  }
  document.addEventListener('click', unlock, { once: true, passive: true })
  document.addEventListener('keydown', unlock, { once: true, passive: true })
  document.addEventListener('touchstart', unlock, { once: true, passive: true })
})

const isCurrentStation = computed(() => player.stationSlug === props.station.slug)
const isPlaying = computed(() => isCurrentStation.value && player.isPlaying)
const isConnecting = computed(() => isCurrentStation.value && player.isLoading && !player.isPlaying)
const isMuted = computed(() => player.muted || player.volume === 0)

// Live indicator: viene de Icecast metadata (source client lo actualiza cuando hay live)
const live = computed(() => {
  if (!props.interactive) return false
  const track = icecast.metadata.value
  return track?.isLive === true && track?.title?.startsWith('🔴 EN VIVO') === true
})

const listeners = computed(() => (props.interactive ? icecast.listeners.value : null))
const errorMessage = computed(() => (isCurrentStation.value ? player.error : null))

const currentTrack = computed(() => {
  if (!props.interactive) return null
  if (isCurrentStation.value && player.metadata) return player.metadata
  return icecast.metadata.value
})

const trackTitle = computed(() => {
  if (errorMessage.value) return errorMessage.value
  if (!props.interactive) return 'Vista previa del reproductor'
  return currentTrack.value?.title || 'Sintonizando la señal…'
})

const trackSubtitle = computed(() => {
  if (errorMessage.value) return 'Pulsa play para reintentar'
  if (!props.interactive) return 'Los metadatos aparecerán al sintonizar'
  const track = currentTrack.value
  if (!track) return 'Cargando información del tema…'
  if (!track.isLive) return 'Transmisión sin señal en este momento'
  return track.artist || 'Artista desconocido'
})

const listenersLabel = computed(() => {
  if (listeners.value === null) return null
  return new Intl.NumberFormat('es').format(Math.max(0, listeners.value))
})

const volumeStyle = computed(() => ({ '--range-progress': `${player.volumePercent}%` }))

function onToggle(): void {
  if (!props.interactive) return
  void player.toggle(props.station)
}

function onVolumeInput(event: Event): void {
  const target = event.target as HTMLInputElement
  player.setVolume(Number(target.value) / 100)
}
</script>

<template>
  <div
    class="glass-panel z-40 border-x-0 border-b-0"
    :class="embedded ? 'absolute inset-x-0 bottom-0' : 'fixed inset-x-0 bottom-0'"
    data-testid="radio-player"
  >
    <!-- Línea de acento superior -->
    <div class="h-[2px] w-full bg-gradient-to-r from-primary via-accent to-secondary opacity-80"></div>

    <div class="section-shell flex items-center gap-3 py-3 sm:gap-5">
      <!-- Play / Pausa -->
      <button
        type="button"
        class="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary shadow-glow transition hover:brightness-110 active:scale-95 disabled:cursor-default disabled:opacity-70 sm:h-14 sm:w-14"
        :disabled="!interactive || isConnecting"
        :aria-label="isPlaying ? 'Pausar transmisión' : 'Escuchar en vivo'"
        @click="onToggle"
      >
        <LoaderCircle v-if="isConnecting" class="h-5 w-5 animate-spin sm:h-6 sm:w-6" />
        <Pause v-else-if="isPlaying" class="h-5 w-5 sm:h-6 sm:w-6" fill="currentColor" />
        <Play v-else class="ml-0.5 h-5 w-5 sm:h-6 sm:w-6" fill="currentColor" />
      </button>

      <!-- Identidad de la emisora -->
      <div class="hidden h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-brand-sm border border-line bg-surface sm:flex">
        <img
          v-if="station.themeConfig.logoUrl"
          :src="station.themeConfig.logoUrl"
          :alt="station.name"
          class="h-full w-full object-cover"
        />
        <Radio v-else class="h-5 w-5 text-primary" />
      </div>

      <div class="min-w-0 flex-1 sm:max-w-[230px] lg:max-w-[270px]">
        <div class="flex items-center gap-2">
          <span class="truncate font-heading text-sm font-semibold text-ink">{{ station.name }}</span>
          
          <!-- Live indicator -->
          <span
            v-if="live"
            class="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-danger animate-pulse"
          >
            <Mic class="h-3 w-3" />
            <span class="relative flex h-1.5 w-1.5">
              <span class="absolute inline-flex h-full w-full animate-live-ping rounded-full bg-danger opacity-75"></span>
              <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-danger"></span>
            </span>
            EN VIVO
          </span>
          
          <!-- Ducking indicator: música suave de fondo -->
          <span
            v-else-if="currentTrack && currentTrack.isLive && !live"
            class="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber/15 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-amber"
          >
            <Headphones class="h-3 w-3" />
            Música de fondo
          </span>
          <!-- v-else para cerrar la cadena v-if/v-else-if -->
          <p v-else class="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
            <span class="truncate">
              {{ listenersLabel ? `${listenersLabel} oyentes ahora` : 'Streaming 24/7' }}
            </span>
          </p>
        </div>
      </div>

      <div class="hidden h-8 w-px shrink-0 bg-line md:block"></div>

      <!-- Tema actual -->
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-semibold" :class="errorMessage ? 'text-danger' : 'text-ink'">
          {{ trackTitle }}
        </p>
        <p class="truncate text-xs text-muted">{{ trackSubtitle }}</p>
      </div>

      <!-- Visualizador -->
      <div class="hidden shrink-0 md:block">
        <Visualizer :active="isPlaying" :bars="22" :height="34" class="w-24 lg:w-32" />
      </div>

      <!-- Volumen -->
      <div class="hidden shrink-0 items-center gap-2 lg:flex">
        <button
          type="button"
          class="icon-btn"
          :aria-label="isMuted ? 'Activar sonido' : 'Silenciar'"
          :disabled="!interactive"
          @click="player.toggleMute()"
        >
          <VolumeX v-if="isMuted" class="h-4 w-4" />
          <Volume2 v-else class="h-4 w-4" />
        </button>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="range-input w-24"
          :value="player.volumePercent"
          :style="volumeStyle"
          aria-label="Volumen"
          :disabled="!interactive"
          @input="onVolumeInput"
        />
      </div>
    </div>
  </div>
</template>
