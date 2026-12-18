<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowLeft, Check, CircleAlert, ExternalLink, LoaderCircle, LogOut, Monitor, Music2, Radio, Save, Smartphone, Tablet } from 'lucide-vue-next'
import ThemeSidebar from '@/components/editor/ThemeSidebar.vue'
import SectionManager from '@/components/editor/SectionManager.vue'
import HeroSection from '@/components/sections/HeroSection.vue'
import ServicesSection from '@/components/sections/ServicesSection.vue'
import BioSection from '@/components/sections/BioSection.vue'
import ScheduleSection from '@/components/sections/ScheduleSection.vue'
import TrackHistory from '@/components/TrackHistory.vue'
import RadioPlayer from '@/components/RadioPlayer.vue'
import { themeToStyleObject } from '@/composables/useStationTheme'
import { useAuthStore } from '@/stores/authStore'
import { useStationStore } from '@/stores/stationStore'
import { THEME_PRESETS, type SectionType, type Station } from '@/types/radio'

const props = defineProps<{ stationSlug: string }>()

const router = useRouter()
const auth = useAuthStore()
const stationStore = useStationStore()

type PreviewDevice = 'desktop' | 'tablet' | 'mobile'
const device = ref<PreviewDevice>('desktop')

const station = computed(() => stationStore.bySlug[props.stationSlug] ?? null)

watch(
  station,
  (value) => {
    // Inicia (o cambia) el borrador solo para esta emisora.
    if (value && stationStore.draftSlug !== value.slug) {
      stationStore.beginDraft(value)
    }
  },
  { immediate: true },
)

const draftTheme = computed(() => stationStore.draftTheme ?? station.value?.themeConfig ?? null)
const draftSections = computed(() => stationStore.draftSections ?? station.value?.sections ?? [])

const previewStation = computed<Station | null>(() => {
  if (!station.value || !draftTheme.value) return null
  return {
    ...station.value,
    themeConfig: draftTheme.value,
    sections: draftSections.value,
  }
})

const previewStyle = computed(() => (draftTheme.value ? themeToStyleObject(draftTheme.value) : {}))

const previewWidthClass = computed(() => {
  switch (device.value) {
    case 'mobile':
      return 'max-w-[390px]'
    case 'tablet':
      return 'max-w-[768px]'
    default:
      return 'max-w-full'
  }
})

const canSave = computed(() => stationStore.isDirty && stationStore.saveState !== 'saving')
const saveLabel = computed(() => {
  switch (stationStore.saveState) {
    case 'saving':
      return 'Guardando…'
    case 'saved':
      return stationStore.isDirty ? 'Guardar cambios' : 'Publicado'
    case 'error':
      return 'Reintentar guardado'
    default:
      return 'Guardar cambios'
  }
})

const sectionComponents: Record<SectionType, unknown> = {
  hero: HeroSection,
  services: ServicesSection,
  bio: BioSection,
  schedule: ScheduleSection,
}

const visibleSections = computed(() => (previewStation.value ? previewStation.value.sections.filter((s) => s.visible) : []))

function sectionProps(type: SectionType) {
  const current = previewStation.value!
  switch (type) {
    case 'hero':
      // Vista previa: sin audio real ni polling; muestra el hero con la marca/tema.
      return { station: current, liveMetadata: null, listeners: null, interactive: false }
    case 'services':
      return { services: current.services, stationName: current.name }
    case 'bio':
      return { bio: current.bio, stationName: current.name }
    case 'schedule':
      return { schedule: current.schedule }
  }
}

function onApplyPreset(presetId: string): void {
  const preset = THEME_PRESETS.find((item) => item.id === presetId)
  if (preset) stationStore.updateDraftTheme(preset.values)
}

async function onSave(): Promise<void> {
  if (!canSave.value) return
  try {
    await stationStore.saveDraft()
  } catch {
    // El store expone saveError; no se propaga para no romper la UI.
  }
}

async function onLogout(): Promise<void> {
  stationStore.endDraft()
  auth.logout()
  await router.replace({ name: 'login' })
}
</script>

<template>
  <div class="min-h-screen bg-[#09090c] text-ink">
    <!-- Top bar -->
    <header class="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-xl">
      <div class="mx-auto flex max-w-[1800px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-brand-sm bg-primary text-on-primary shadow-glow">
            <Radio class="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold text-ink">
              {{ station?.name ?? 'Panel de emisora' }}
              <span class="ml-1 font-normal text-muted">/ editor</span>
            </p>
            <p class="truncate text-[11px] text-muted">
              <span v-if="auth.user">{{ auth.user.name }}</span>
              <span v-if="auth.isSuperAdmin" class="ml-2 rounded-full bg-primary/15 px-2 py-0.5 font-semibold text-primary">SUPER_ADMIN</span>
            </p>
          </div>
        </div>

        <div class="ml-auto flex flex-wrap items-center gap-2">
          <div class="hidden items-center rounded-brand-sm border border-line bg-surface/60 p-1 md:flex">
            <button type="button" class="icon-btn" :class="device === 'desktop' ? 'bg-ink/10 text-ink' : ''" aria-label="Vista escritorio" title="Escritorio" @click="device = 'desktop'"><Monitor class="h-4 w-4" /></button>
            <button type="button" class="icon-btn" :class="device === 'tablet' ? 'bg-ink/10 text-ink' : ''" aria-label="Vista tableta" title="Tableta" @click="device = 'tablet'"><Tablet class="h-4 w-4" /></button>
            <button type="button" class="icon-btn" :class="device === 'mobile' ? 'bg-ink/10 text-ink' : ''" aria-label="Vista móvil" title="Móvil" @click="device = 'mobile'"><Smartphone class="h-4 w-4" /></button>
          </div>

          <RouterLink
            v-if="station"
            :to="{ name: 'station-admin-library', params: { stationSlug: station.slug } }"
            class="btn btn-secondary btn-sm"
          >
            <Music2 class="h-4 w-4" />
            <span class="hidden sm:inline">Biblioteca</span>
          </RouterLink>
          <RouterLink
            v-if="station"
            :to="{ name: 'station-public', params: { stationSlug: station.slug } }"
            class="btn btn-secondary btn-sm"
            target="_blank"
          >
            <ExternalLink class="h-4 w-4" />
            <span class="hidden sm:inline">Ver sitio</span>
          </RouterLink>

          <button type="button" class="btn btn-ghost btn-sm" @click="onLogout">
            <LogOut class="h-4 w-4" />
            <span class="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>
    </header>

    <div class="mx-auto grid max-w-[1800px] gap-0 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
      <!-- Sidebar editor -->
      <aside class="border-b border-line bg-surface/35 lg:min-h-[calc(100vh-65px)] lg:border-b-0 lg:border-r">
        <div class="sticky top-[65px] flex max-h-[calc(100vh-65px)] flex-col">
          <div class="border-b border-line px-5 py-4">
            <p class="eyebrow mb-2">Editor no-code</p>
            <h1 class="font-heading text-xl font-bold text-ink">Personaliza tu emisora</h1>
            <p class="mt-1 text-sm leading-relaxed text-muted">
              Los cambios se reflejan en vivo en la vista previa. Nada se publica hasta que pulses <span class="font-medium text-ink/85">Guardar</span>.
            </p>
          </div>

          <div class="flex-1 space-y-8 overflow-y-auto px-5 py-5">
            <ThemeSidebar
              v-if="draftTheme"
              :theme="draftTheme"
              :disabled="stationStore.saveState === 'saving'"
              @update="stationStore.updateDraftTheme($event)"
              @apply-preset="onApplyPreset"
              @reset="stationStore.resetDraft()"
            />

            <div class="border-t border-line pt-6">
              <SectionManager
                :sections="draftSections"
                :disabled="stationStore.saveState === 'saving'"
                @toggle="stationStore.toggleSection($event)"
                @move="(id, dir) => stationStore.moveSection(id, dir)"
              />
            </div>
          </div>

          <div class="border-t border-line bg-bg/60 px-5 py-4 backdrop-blur">
            <div class="mb-3 flex min-h-[20px] items-center gap-2 text-xs">
              <template v-if="stationStore.saveState === 'saving'">
                <LoaderCircle class="h-3.5 w-3.5 animate-spin text-primary" />
                <span class="text-muted">Guardando cambios…</span>
              </template>
              <template v-else-if="stationStore.saveState === 'error'">
                <CircleAlert class="h-3.5 w-3.5 text-danger" />
                <span class="text-danger">{{ stationStore.saveError || 'No se pudo guardar.' }}</span>
              </template>
              <template v-else-if="stationStore.saveState === 'saved' && !stationStore.isDirty">
                <Check class="h-3.5 w-3.5 text-success" />
                <span class="text-success">Cambios publicados.</span>
              </template>
              <template v-else-if="stationStore.isDirty">
                <span class="h-1.5 w-1.5 rounded-full bg-amber-400"></span>
                <span class="text-muted">Tienes cambios sin publicar.</span>
              </template>
              <template v-else>
                <span class="text-muted">Sin cambios pendientes.</span>
              </template>
            </div>

            <div class="flex gap-2">
              <button type="button" class="btn btn-secondary flex-1" :disabled="!stationStore.isDirty || stationStore.saveState === 'saving'" @click="stationStore.resetDraft()">
                Descartar
              </button>
              <button type="button" class="btn btn-primary flex-1" :disabled="!canSave" @click="onSave">
                <LoaderCircle v-if="stationStore.saveState === 'saving'" class="h-4 w-4 animate-spin" />
                <Save v-else class="h-4 w-4" />
                {{ saveLabel }}
              </button>
            </div>
          </div>
        </div>
      </aside>

      <!-- Vista previa en vivo -->
      <section class="min-w-0 bg-[#0f0f14] p-3 sm:p-5 lg:p-6">
        <div class="mb-3 flex items-center justify-between gap-3 px-1">
          <div>
            <p class="text-sm font-semibold text-ink">Vista previa en vivo</p>
            <p class="text-xs text-muted">Así verán tu emisora los oyentes. El reproductor es solo una maqueta en el editor.</p>
          </div>
          <RouterLink v-if="station" :to="{ name: 'station-public', params: { stationSlug: station.slug } }" class="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            <ArrowLeft class="h-3.5 w-3.5" />
            Abrir página pública
          </RouterLink>
        </div>

        <div class="mx-auto transition-all duration-300" :class="previewWidthClass">
          <div class="overflow-hidden rounded-[calc(var(--radius-brand)*1.2)] border border-line bg-bg shadow-panel">
            <!-- Barra de navegador simulada -->
            <div class="flex items-center gap-2 border-b border-line bg-surface/80 px-4 py-2.5">
              <span class="flex gap-1.5" aria-hidden="true">
                <span class="h-2.5 w-2.5 rounded-full bg-danger/70"></span>
                <span class="h-2.5 w-2.5 rounded-full bg-secondary/70"></span>
                <span class="h-2.5 w-2.5 rounded-full bg-success/70"></span>
              </span>
              <div class="mx-auto flex min-w-0 max-w-md flex-1 items-center justify-center rounded-md bg-bg/70 px-3 py-1 text-[11px] text-muted">
                <span class="truncate">emisora.app/<span class="text-ink/80">{{ station?.slug }}</span></span>
              </div>
            </div>

            <!--
              El tema del borrador se aplica SOLO a este contenedor (estilo inline).
              Así la vista previa refleja draftTheme en tiempo real sin tocar :root
              ni el tema público persistido.
            -->
            <div
              v-if="previewStation"
              class="relative isolate overflow-x-hidden bg-bg text-ink"
              :style="previewStyle"
            >
              <div class="pointer-events-none absolute inset-x-0 top-0 z-20 border-b border-line/40 bg-bg/20 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/70 backdrop-blur-sm">
                Vista previa · {{ previewStation.name }}
              </div>

              <main>
                <component
                  :is="sectionComponents[section.id]"
                  v-for="section in visibleSections"
                  :id="`preview-${section.id}`"
                  :key="section.id"
                  v-bind="sectionProps(section.id)"
                />
              </main>

              <div class="border-t border-line px-5 py-10 pb-28">
                <div class="mx-auto max-w-6xl">
                  <TrackHistory :items="[]" :limit="5" subtitle="El historial real aparece en la página pública al reproducir." />
                </div>
              </div>

              <RadioPlayer :station="previewStation" :embedded="true" :interactive="false" />
            </div>

            <div v-else class="flex min-h-[320px] items-center justify-center p-10 text-sm text-muted">
              Cargando editor…
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
