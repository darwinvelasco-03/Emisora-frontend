<script setup lang="ts">
import { computed } from 'vue'
import { MapPin, Pause, Play, Radio, Users } from 'lucide-vue-next'
import Visualizer from '@/components/Visualizer.vue'
import { usePlayerStore } from '@/stores/playerStore'
import type { Station, TrackMetadata } from '@/types/radio'

const props = withDefaults(
  defineProps<{
    station: Station
    /** Metadatos en vivo (del polling Icecast). Si se omiten, se usa playerStore. */
    liveMetadata?: TrackMetadata | null
    listeners?: number | null
    /** En la vista previa del editor se desactiva el audio real. */
    interactive?: boolean
  }>(),
  { liveMetadata: null, listeners: null, interactive: true },
)

const player = usePlayerStore()

const isCurrent = computed(() => player.stationSlug === props.station.slug)
const isPlaying = computed(() => isCurrent.value && player.isPlaying)
const isConnecting = computed(() => isCurrent.value && player.isLoading && !player.isPlaying)

const metadata = computed(() => {
  if (props.liveMetadata) return props.liveMetadata
  if (isCurrent.value && player.metadata) return player.metadata
  return null
})

const nowPlaying = computed(() => {
  if (!metadata.value) return 'Sintoniza para ver lo que está sonando'
  const { title, artist } = metadata.value
  if (artist) return `${artist} — ${title}`
  return title
})

const listenersLabel = computed(() => {
  const value = props.listeners ?? metadata.value?.listeners ?? null
  if (value === null) return null
  return new Intl.NumberFormat('es').format(Math.max(0, value))
})

const heroStyle = computed(() => {
  const image = props.station.themeConfig.heroImageUrl
  const overlay = props.station.themeConfig.heroOverlay
  if (!image) {
    return {
      backgroundImage:
        'radial-gradient(120% 90% at 12% 0%, color-mix(in srgb, var(--color-primary) 32%, transparent) 0%, transparent 55%), radial-gradient(80% 70% at 88% 10%, color-mix(in srgb, var(--color-accent) 22%, transparent) 0%, transparent 55%), linear-gradient(180deg, color-mix(in srgb, var(--color-surface) 70%, transparent), var(--color-bg))',
    }
  }
  return {
    backgroundImage: `linear-gradient(180deg, rgba(0,0,0,${overlay * 0.45}) 0%, rgba(0,0,0,${overlay}) 65%, var(--color-bg) 100%), url("${image}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  }
})

function onToggle(): void {
  if (!props.interactive) return
  void player.toggle(props.station)
}
</script>

<template>
  <section class="relative overflow-hidden" :style="heroStyle" aria-label="Portada de la emisora">
    <div class="pointer-events-none absolute inset-0 bg-grid-soft opacity-25"></div>
    <div class="pointer-events-none absolute -right-16 top-10 h-72 w-72 rounded-full bg-primary/20 blur-3xl"></div>
    <div class="pointer-events-none absolute -left-10 bottom-0 h-64 w-64 rounded-full bg-accent/15 blur-3xl"></div>

    <div class="section-shell relative grid min-h-[72vh] items-end gap-10 pb-14 pt-28 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pb-20 lg:pt-32">
      <div class="animate-fade-up">
        <div class="mb-6 flex flex-wrap items-center gap-3">
          <span class="live-badge">
            <span class="relative flex h-2 w-2">
              <span class="absolute inline-flex h-full w-full animate-live-ping rounded-full bg-danger opacity-75"></span>
              <span class="relative inline-flex h-2 w-2 rounded-full bg-danger"></span>
            </span>
            En vivo
          </span>
          <span
            v-if="station.city"
            class="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg/35 px-3 py-1 text-xs font-medium text-ink/85 backdrop-blur"
          >
            <MapPin class="h-3.5 w-3.5 text-primary" />
            {{ station.city }}
          </span>
          <span
            v-if="listenersLabel"
            class="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg/35 px-3 py-1 text-xs font-medium text-ink/85 backdrop-blur"
          >
            <Users class="h-3.5 w-3.5 text-primary" />
            {{ listenersLabel }} oyentes
          </span>
        </div>

        <p class="eyebrow mb-4">
          <span class="h-px w-8 bg-primary/70"></span>
          {{ station.themeConfig.brandName || station.name }}
        </p>

        <h1 class="max-w-4xl font-heading text-5xl font-extrabold leading-[0.92] tracking-tight text-ink text-balance sm:text-6xl lg:text-7xl xl:text-8xl">
          {{ station.name }}
        </h1>

        <p class="mt-6 max-w-2xl text-base leading-relaxed text-ink/80 text-pretty sm:text-lg lg:text-xl">
          {{ station.tagline }}
        </p>

        <div class="mt-8 flex flex-wrap items-center gap-4">
          <button
            type="button"
            class="btn btn-primary min-w-[170px]"
            :disabled="!interactive || isConnecting"
            @click="onToggle"
          >
            <Pause v-if="isPlaying" class="h-4 w-4" fill="currentColor" />
            <Play v-else class="h-4 w-4" fill="currentColor" />
            {{ isConnecting ? 'Conectando…' : isPlaying ? 'Pausar' : 'Escuchar en vivo' }}
          </button>

          <div class="flex min-w-0 items-center gap-3 rounded-brand border border-line bg-bg/35 px-4 py-3 backdrop-blur">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Radio class="h-4 w-4" />
            </span>
            <div class="min-w-0">
              <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Ahora suena</p>
              <p class="truncate text-sm font-medium text-ink">{{ nowPlaying }}</p>
            </div>
          </div>
        </div>

        <div class="mt-8 max-w-md">
          <Visualizer :active="isPlaying" :bars="36" :height="52" variant="bars" />
        </div>
      </div>

      <div class="relative mx-auto w-full max-w-xl animate-fade-up [animation-delay:120ms] lg:justify-self-end">
        <div class="absolute -inset-4 rounded-[calc(var(--radius-brand)*2)] bg-gradient-to-br from-primary/25 via-transparent to-accent/20 blur-2xl"></div>
        <div class="relative overflow-hidden rounded-[calc(var(--radius-brand)*1.4)] border border-line/80 bg-surface/35 shadow-panel backdrop-blur-sm">
          <img
            v-if="station.themeConfig.heroImageUrl"
            :src="station.themeConfig.heroImageUrl"
            :alt="`Estudio de ${station.name}`"
            class="aspect-[4/5] w-full object-cover"
            loading="eager"
            decoding="async"
          />
          <div v-else class="flex aspect-[4/5] w-full items-end bg-gradient-to-br from-primary/25 via-surface to-bg p-8">
            <div>
              <p class="font-heading text-6xl font-extrabold leading-none text-primary/25 sm:text-8xl">ON AIR</p>
              <p class="mt-4 max-w-xs text-sm leading-relaxed text-muted">
                Sube una imagen de portada desde el editor para personalizar esta sección.
              </p>
            </div>
          </div>

          <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent p-5 pt-20">
            <div class="flex items-end justify-between gap-4">
              <div>
                <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-white/70">Señal en directo</p>
                <p class="mt-1 font-heading text-2xl font-bold text-white">{{ station.themeConfig.brandName || station.name }}</p>
              </div>
              <div class="rounded-brand-sm border border-white/15 bg-black/30 px-3 py-2 backdrop-blur">
                <p class="text-[10px] font-semibold uppercase tracking-wider text-white/60">Frecuencia</p>
                <p class="text-sm font-bold text-white">24 / 7</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
