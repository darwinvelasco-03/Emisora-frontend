<script setup lang="ts">
/**
 * Historial de canciones reproducidas recientemente.
 * Es un componente presentacional: recibe los temas (normalmente desde
 * `playerStore.history`, alimentado por `useIcecast`).
 */
import { computed } from 'vue'
import { Clock3, History, Music2, Radio } from 'lucide-vue-next'
import type { TrackHistoryItem } from '@/types/radio'

const props = withDefaults(
  defineProps<{
    items?: TrackHistoryItem[]
    limit?: number
    title?: string
    subtitle?: string
  }>(),
  {
    items: () => [],
    limit: 6,
    title: 'Últimos temas',
    subtitle: 'Lo que acaba de sonar en la emisora',
  },
)

const visibleItems = computed(() => props.items.slice(0, Math.max(1, props.limit)))

const timeFormatter = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' })

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--:--'
  return timeFormatter.format(date)
}
</script>

<template>
  <section class="rounded-brand border border-line bg-surface/60 p-5 sm:p-6">
    <header class="mb-4 flex items-start justify-between gap-4">
      <div>
        <h3 class="flex items-center gap-2 font-heading text-lg font-semibold text-ink">
          <History class="h-4 w-4 text-primary" :stroke-width="2.4" />
          {{ title }}
        </h3>
        <p class="mt-1 text-xs text-muted">{{ subtitle }}</p>
      </div>
      <span
        class="hidden shrink-0 items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-muted sm:inline-flex"
      >
        <Clock3 class="h-3.5 w-3.5" />
        Hora local
      </span>
    </header>

    <ol v-if="visibleItems.length > 0" class="space-y-2">
      <li
        v-for="(item, index) in visibleItems"
        :key="item.id"
        class="flex items-center gap-3 rounded-brand-sm border p-2.5 transition sm:gap-4 sm:p-3"
        :class="
          index === 0
            ? 'border-primary/40 bg-primary/10'
            : 'border-transparent bg-bg/40 hover:border-line hover:bg-bg/70'
        "
      >
        <div
          class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-brand-sm"
          :class="index === 0 ? 'bg-primary text-on-primary' : 'bg-surface2 text-muted'"
        >
          <Music2 class="h-4 w-4" />
          <span v-if="index === 0" class="absolute -right-1 -top-1 flex h-3 w-3">
            <span class="absolute inline-flex h-full w-full animate-live-ping rounded-full bg-danger opacity-70"></span>
            <span class="relative inline-flex h-3 w-3 rounded-full border-2 border-surface bg-danger"></span>
          </span>
        </div>

        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-semibold text-ink">{{ item.title }}</p>
          <p class="truncate text-xs text-muted">
            {{ item.artist || 'Artista desconocido' }}<template v-if="item.album"> · {{ item.album }}</template>
          </p>
        </div>

        <div class="flex shrink-0 flex-col items-end gap-1">
          <span class="text-xs font-medium tabular-nums text-muted">{{ formatTime(item.startedAt) }}</span>
          <span
            v-if="index === 0"
            class="rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary"
          >
            Sonando
          </span>
        </div>
      </li>
    </ol>

    <div
      v-else
      class="flex flex-col items-center justify-center gap-2 rounded-brand-sm border border-dashed border-line px-4 py-8 text-center"
    >
      <span class="flex h-11 w-11 items-center justify-center rounded-full bg-surface2 text-muted">
        <Radio class="h-5 w-5" />
      </span>
      <p class="text-sm font-medium text-ink/85">Aún no hay temas registrados</p>
      <p class="max-w-xs text-xs leading-relaxed text-muted">
        La programación musical aparecerá aquí en cuanto la emisora empiece a transmitir.
      </p>
    </div>
  </section>
</template>
