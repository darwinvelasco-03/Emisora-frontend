/**
 * Catálogo de emisoras + borrador del editor no-code.
 *
 * Aislamiento multi-tenant:
 *  - Cada emisora se indexa por `slug` normalizado; nunca se mezclan objetos
 *    entre emisoras.
 *  - `draftTheme` / `draftSections` son copias profundas de UNA sola emisora
 *    (`draftSlug`). La vista pública lee `bySlug[slug].themeConfig` (persistido)
 *    y el editor lee el borrador; solo `saveDraft()` los sincroniza vía API.
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { SectionConfig, SectionType, Station, StationUpdatePayload, ThemeConfig } from '@/types/radio'
import { cloneSections, cloneTheme } from '@/types/radio'
import { stationsApi } from '@/services/api'
import { ApiError } from '@/services/http'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function normalizeStationSlug(value: string): string {
  return value.trim().toLowerCase()
}

function themesEqual(a: ThemeConfig, b: ThemeConfig): boolean {
  return (Object.keys(a) as (keyof ThemeConfig)[]).every((key) => a[key] === b[key])
}

function sectionsEqual(a: SectionConfig[], b: SectionConfig[]): boolean {
  return a.length === b.length && a.every((section, index) => section.id === b[index].id && section.visible === b[index].visible)
}

export const useStationStore = defineStore('station', () => {
  // --- Catálogo (persistido) ---
  const bySlug = ref<Record<string, Station>>({})
  const slugs = ref<string[]>([])
  const loadingSlugs = ref<Record<string, boolean>>({})
  const listLoaded = ref(false)
  const listLoading = ref(false)
  const error = ref<string | null>(null)

  // --- Borrador del editor ---
  const draftSlug = ref<string | null>(null)
  const draftTheme = ref<ThemeConfig | null>(null)
  const draftSections = ref<SectionConfig[] | null>(null)
  const saveState = ref<SaveState>('idle')
  const saveError = ref<string | null>(null)
  const savedAt = ref<number | null>(null)

  const inflight = new Map<string, Promise<Station | null>>()

  const stations = computed<Station[]>(() => {
    const result: Station[] = []
    for (const slug of slugs.value) {
      const station = bySlug.value[slug]
      if (station) result.push(station)
    }
    return result
  })

  const draftStation = computed<Station | null>(() => (draftSlug.value ? bySlug.value[draftSlug.value] ?? null : null))
  const hasDraft = computed(() => draftSlug.value !== null && draftTheme.value !== null && draftSections.value !== null)

  const isDirty = computed(() => {
    const station = draftStation.value
    if (!station || !draftTheme.value || !draftSections.value) return false
    return !themesEqual(draftTheme.value, station.themeConfig) || !sectionsEqual(draftSections.value, station.sections)
  })

  function isLoadingStation(slug: string): boolean {
    return Boolean(loadingSlugs.value[normalizeStationSlug(slug)])
  }

  /** Lista pública de emisoras (para el redirect de `/` y el login). */
  async function fetchStations(force = false): Promise<Station[]> {
    if (listLoaded.value && !force) return stations.value
    listLoading.value = true
    try {
      const list = await stationsApi.list()
      const next: Record<string, Station> = {}
      const nextSlugs: string[] = []
      for (const station of list) {
        next[station.slug] = station
        nextSlugs.push(station.slug)
      }
      bySlug.value = next
      slugs.value = nextSlugs
      listLoaded.value = true
      error.value = null
    } catch (caught) {
      error.value = ApiError.from(caught).message
    } finally {
      listLoading.value = false
    }
    return stations.value
  }

  /**
   * Carga una emisora por slug (con caché y deduplicación de solicitudes).
   * Devuelve null si el slug no es válido, no existe (404) o falla la red
   * (en ese caso `error` contiene el mensaje).
   */
  async function loadStation(slug: string, options: { force?: boolean } = {}): Promise<Station | null> {
    const key = normalizeStationSlug(slug)
    if (!SLUG_PATTERN.test(key)) return null

    const cached = bySlug.value[key]
    if (cached && !options.force) return cached

    if (!options.force) {
      const pending = inflight.get(key)
      if (pending) return pending
    }

    loadingSlugs.value = { ...loadingSlugs.value, [key]: true }
    error.value = null

    const task: Promise<Station | null> = stationsApi
      .getBySlug(key)
      .then((station) => {
        const normalized: Station = { ...station, slug: key }
        bySlug.value = { ...bySlug.value, [key]: normalized }
        if (!slugs.value.includes(key)) slugs.value = [...slugs.value, key]
        return normalized
      })
      .catch((caught) => {
        const apiError = ApiError.from(caught)
        // 404 = emisora inexistente (no es un error de red).
        if (apiError.status !== 404) error.value = apiError.message
        return null
      })
      .finally(() => {
        inflight.delete(key)
        const next = { ...loadingSlugs.value }
        delete next[key]
        loadingSlugs.value = next
      })

    inflight.set(key, task)
    return task
  }

  /* ----------------------------- Borrador ----------------------------- */

  /** Inicia un borrador limpio a partir de la emisora persistida. */
  function beginDraft(station: Station): void {
    draftSlug.value = station.slug
    draftTheme.value = cloneTheme(station.themeConfig)
    draftSections.value = cloneSections(station.sections)
    saveState.value = 'idle'
    saveError.value = null
  }

  function markEditing(): void {
    if (saveState.value === 'saved' || saveState.value === 'error') {
      saveState.value = 'idle'
      saveError.value = null
    }
  }

  function updateDraftTheme(patch: Partial<ThemeConfig>): void {
    if (!draftTheme.value) return
    draftTheme.value = { ...draftTheme.value, ...patch }
    markEditing()
  }

  function setDraftSections(sections: SectionConfig[]): void {
    draftSections.value = cloneSections(sections)
    markEditing()
  }

  function toggleSection(id: SectionType): void {
    if (!draftSections.value) return
    draftSections.value = draftSections.value.map((section) =>
      section.id === id ? { ...section, visible: !section.visible } : section,
    )
    markEditing()
  }

  function moveSection(id: SectionType, direction: -1 | 1): void {
    const sections = draftSections.value
    if (!sections) return
    const index = sections.findIndex((section) => section.id === id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= sections.length) return
    const next = sections.map((section) => ({ ...section }))
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    draftSections.value = next
    markEditing()
  }

  /** Descarta los cambios locales y vuelve a la versión persistida. */
  function resetDraft(): void {
    const station = draftStation.value
    if (!station) return
    draftTheme.value = cloneTheme(station.themeConfig)
    draftSections.value = cloneSections(station.sections)
    saveState.value = 'idle'
    saveError.value = null
  }

  /** Persiste el borrador (solo entonces cambia el tema público). */
  async function saveDraft(): Promise<Station | null> {
    const slug = draftSlug.value
    const theme = draftTheme.value
    const sections = draftSections.value
    if (!slug || !theme || !sections) return null

    saveState.value = 'saving'
    saveError.value = null
    try {
      const payload: StationUpdatePayload = {
        themeConfig: cloneTheme(theme),
        sections: cloneSections(sections),
      }
      const updated = await stationsApi.update(slug, payload)
      bySlug.value = { ...bySlug.value, [slug]: updated }
      // Se adopta la versión del servidor (puede venir normalizada).
      draftTheme.value = cloneTheme(updated.themeConfig)
      draftSections.value = cloneSections(updated.sections)
      saveState.value = 'saved'
      savedAt.value = Date.now()
      return updated
    } catch (caught) {
      const apiError = ApiError.from(caught)
      saveError.value = apiError.message
      saveState.value = 'error'
      throw apiError
    }
  }

  /** Cierra el borrador al salir del editor. */
  function endDraft(): void {
    draftSlug.value = null
    draftTheme.value = null
    draftSections.value = null
    saveState.value = 'idle'
    saveError.value = null
  }

  return {
    // catálogo
    bySlug,
    slugs,
    stations,
    listLoaded,
    listLoading,
    error,
    isLoadingStation,
    fetchStations,
    loadStation,
    // borrador
    draftSlug,
    draftTheme,
    draftSections,
    draftStation,
    hasDraft,
    isDirty,
    saveState,
    saveError,
    savedAt,
    beginDraft,
    updateDraftTheme,
    setDraftSections,
    toggleSection,
    moveSection,
    resetDraft,
    saveDraft,
    endDraft,
  }
})
