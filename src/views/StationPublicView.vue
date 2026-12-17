<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowRight, LoaderCircle, Radio, ShieldAlert } from 'lucide-vue-next'
import HeroSection from '@/components/sections/HeroSection.vue'
import ServicesSection from '@/components/sections/ServicesSection.vue'
import BioSection from '@/components/sections/BioSection.vue'
import ScheduleSection from '@/components/sections/ScheduleSection.vue'
import TrackHistory from '@/components/TrackHistory.vue'
import RadioPlayer from '@/components/RadioPlayer.vue'
import { applyThemeToElement, resetThemeOnElement } from '@/composables/useStationTheme'
import { usePlayerStore } from '@/stores/playerStore'
import { normalizeStationSlug, useStationStore } from '@/stores/stationStore'
import type { SectionType } from '@/types/radio'

const props = defineProps<{ stationSlug: string }>()

const route = useRoute()
const stationStore = useStationStore()
const player = usePlayerStore()

const slug = computed(() => normalizeStationSlug(props.stationSlug || String(route.params.stationSlug ?? '')))
const station = computed(() => stationStore.bySlug[slug.value] ?? null)
const isLoading = computed(() => stationStore.isLoadingStation(slug.value))
const loadError = computed(() => stationStore.error)
const accessDenied = computed(() => route.query.acceso === 'denegado')

const missingBannerDismissed = ref(false)
const showMissingBanner = computed(() => accessDenied.value && !missingBannerDismissed.value)

async function ensureStation(force = false): Promise<void> {
  if (!slug.value) return
  await stationStore.loadStation(slug.value, { force })
}

watch(slug, () => { void ensureStation() }, { immediate: true })

// Tema público: se aplica a :root solo mientras esta vista está activa.
watch(
  () => station.value?.themeConfig,
  (theme) => {
    if (theme) applyThemeToElement(document.documentElement, theme)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  resetThemeOnElement(document.documentElement)
})

// Los metadatos/historial los alimenta RadioPlayer (useIcecast) en el playerStore.
// La vista solo los lee para el hero y el historial visible.
const liveMetadata = computed(() => {
  const current = station.value
  if (!current) return null
  const meta = player.metadata
  return meta && meta.mountpoint === current.mountpoint ? meta : null
})
const liveListeners = computed(() => liveMetadata.value?.listeners ?? null)

const sectionComponents: Record<SectionType, unknown> = {
  hero: HeroSection,
  services: ServicesSection,
  bio: BioSection,
  schedule: ScheduleSection,
}

const visibleSections = computed(() => {
  const current = station.value
  if (!current) return []
  return current.sections.filter((section) => section.visible)
})

function sectionProps(type: SectionType) {
  const current = station.value!
  switch (type) {
    case 'hero':
      return { station: current, liveMetadata: liveMetadata.value, listeners: liveListeners.value, interactive: true }
    case 'services':
      return { services: current.services, stationName: current.name }
    case 'bio':
      return { bio: current.bio, stationName: current.name }
    case 'schedule':
      return { schedule: current.schedule }
  }
}
</script>

<template>
  <div class="min-h-screen bg-bg text-ink">
    <!-- Banner acceso denegado (guard multi-tenant) -->
    <div
      v-if="showMissingBanner"
      class="fixed left-1/2 top-4 z-50 flex w-[min(92vw,42rem)] -translate-x-1/2 items-start gap-3 rounded-brand border border-danger/30 bg-bg/90 px-4 py-3 text-sm text-ink shadow-panel backdrop-blur"
      role="status"
    >
      <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <p class="flex-1 leading-relaxed">
        No tienes permisos para administrar esta emisora. Puedes ver su portafolio público.
      </p>
      <button type="button" class="icon-btn -mr-1 -mt-1" aria-label="Cerrar aviso" @click="missingBannerDismissed = true">
        <span aria-hidden="true" class="text-base leading-none">×</span>
      </button>
    </div>

    <!-- Loading -->
    <div v-if="isLoading && !station" class="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <span class="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary">
        <LoaderCircle class="h-6 w-6 animate-spin" />
      </span>
      <div>
        <p class="font-heading text-xl font-semibold text-ink">Sintonizando emisora…</p>
        <p class="mt-1 text-sm text-muted">Cargando el portafolio de <span class="text-ink/80">/{{ slug }}</span>.</p>
      </div>
    </div>

    <!-- Error de red -->
    <div v-else-if="loadError && !station" class="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <span class="flex h-14 w-14 items-center justify-center rounded-full bg-danger/15 text-danger">
        <Radio class="h-6 w-6" />
      </span>
      <div>
        <p class="font-heading text-xl font-semibold text-ink">No pudimos cargar la emisora</p>
        <p class="mt-1 max-w-md text-sm leading-relaxed text-muted">{{ loadError }}</p>
      </div>
      <button type="button" class="btn btn-primary" @click="ensureStation(true)">Reintentar</button>
    </div>

    <!-- 404 de emisora -->
    <div v-else-if="!station" class="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <p class="font-heading text-7xl font-extrabold text-primary/25">404</p>
      <div>
        <h1 class="font-heading text-2xl font-bold text-ink sm:text-3xl">Esta emisora no existe</h1>
        <p class="mt-2 max-w-md text-sm leading-relaxed text-muted">
          No encontramos una estación con el enlace <span class="font-medium text-ink/80">/{{ slug }}</span>. Revisa la dirección o vuelve al inicio.
        </p>
      </div>
      <RouterLink to="/" class="btn btn-primary">
        Ir al inicio
        <ArrowRight class="h-4 w-4" />
      </RouterLink>
    </div>

    <!-- Portafolio público -->
    <template v-else>
      <header class="absolute inset-x-0 top-0 z-30">
        <div class="section-shell flex items-center justify-between gap-4 py-5">
          <RouterLink :to="{ name: 'station-public', params: { stationSlug: station.slug } }" class="group inline-flex min-w-0 items-center gap-3">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-brand-sm border border-line/70 bg-bg/40 backdrop-blur">
              <img v-if="station.themeConfig.logoUrl" :src="station.themeConfig.logoUrl" :alt="station.name" class="h-full w-full object-cover" />
              <Radio v-else class="h-5 w-5 text-primary" />
            </span>
            <span class="min-w-0">
              <span class="block truncate font-heading text-base font-bold leading-tight text-ink">{{ station.themeConfig.brandName || station.name }}</span>
              <span class="block truncate text-[11px] uppercase tracking-[0.18em] text-muted">Radio en vivo</span>
            </span>
          </RouterLink>

          <nav class="hidden items-center gap-6 text-sm font-medium text-muted md:flex" aria-label="Secciones">
            <a v-for="section in visibleSections.filter((s) => s.id !== 'hero')" :key="section.id" :href="`#${section.id}`" class="transition hover:text-ink">
              {{ section.id === 'services' ? 'Servicios' : section.id === 'bio' ? 'Nosotros' : 'Programación' }}
            </a>
          </nav>

          <RouterLink :to="{ name: 'login' }" class="btn btn-secondary btn-sm">
            Panel
          </RouterLink>
        </div>
      </header>

      <main>
        <component
          :is="sectionComponents[section.id]"
          v-for="section in visibleSections"
          :id="section.id"
          :key="section.id"
          v-bind="sectionProps(section.id)"
        />

        <section id="history" class="pb-28 pt-4 sm:pb-32">
          <div class="section-shell">
            <TrackHistory :items="player.history" :limit="8" />
          </div>
        </section>
      </main>

      <footer class="border-t border-line pb-32 pt-10">
        <div class="section-shell flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p class="font-heading text-lg font-bold text-ink">{{ station.name }}</p>
            <p class="mt-1 max-w-md text-sm leading-relaxed text-muted">{{ station.tagline }}</p>
          </div>
          <p class="text-xs text-muted">
            © {{ new Date().getFullYear() }} {{ station.name }} · Hecho con Emisora.
          </p>
        </div>
      </footer>

      <RadioPlayer :station="station" />
    </template>
  </div>
</template>
