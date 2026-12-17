<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CalendarDays, Clock3, UserRound } from 'lucide-vue-next'
import { WEEKDAYS, type ScheduleItem, type Weekday } from '@/types/radio'

const props = defineProps<{
  schedule: ScheduleItem[]
}>()

const DAY_INDEX_TO_KEY: Weekday[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function todayKey(): Weekday {
  return DAY_INDEX_TO_KEY[new Date().getDay()] ?? 'monday'
}

function pickInitialDay(): Weekday {
  const today = todayKey()
  const hasToday = props.schedule.some((item) => item.day === today)
  if (hasToday) return today
  const first = props.schedule[0]
  return first?.day ?? 'monday'
}

const activeDay = ref<Weekday>(pickInitialDay())

watch(
  () => props.schedule,
  (next) => {
    if (!next.some((item) => item.day === activeDay.value)) {
      activeDay.value = pickInitialDay()
    }
  },
)

const activeItems = computed(() =>
  props.schedule
    .filter((item) => item.day === activeDay.value)
    .slice()
    .sort((a, b) => a.start.localeCompare(b.start)),
)

const daysWithItems = computed(() => {
  const present = new Set(props.schedule.map((item) => item.day))
  return WEEKDAYS.filter((day) => present.has(day.key))
})

function formatRange(item: ScheduleItem): string {
  return `${item.start} – ${item.end}`
}
</script>

<template>
  <section class="py-20 sm:py-24" aria-labelledby="schedule-title">
    <div class="section-shell">
      <div class="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div class="max-w-2xl">
          <p class="eyebrow mb-4">
            <span class="h-px w-8 bg-primary/70"></span>
            Programación
          </p>
          <h2 id="schedule-title" class="font-heading text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl text-balance">
            Una parrilla hecha
            <span class="text-primary">para acompañarte</span>
          </h2>
          <p class="mt-4 text-base leading-relaxed text-muted text-pretty">
            Programas en vivo, música curada y voces reales. Elige un día para ver la agenda.
          </p>
        </div>

        <div class="inline-flex items-center gap-2 self-start rounded-brand-sm border border-line bg-surface/60 px-3 py-2 text-xs text-muted">
          <CalendarDays class="h-4 w-4 text-primary" />
          Horarios locales de la emisora
        </div>
      </div>

      <!-- Selector de día -->
      <div class="hide-scrollbar -mx-1 mb-8 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Día de la semana">
        <button
          v-for="day in (daysWithItems.length > 0 ? daysWithItems : WEEKDAYS)"
          :key="day.key"
          type="button"
          role="tab"
          :aria-selected="activeDay === day.key"
          class="shrink-0 rounded-brand-sm border px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="
            activeDay === day.key
              ? 'border-primary bg-primary text-on-primary shadow-glow'
              : 'border-line bg-surface/60 text-muted hover:border-primary/40 hover:text-ink'
          "
          @click="activeDay = day.key"
        >
          <span class="sm:hidden">{{ day.short }}</span>
          <span class="hidden sm:inline">{{ day.label }}</span>
        </button>
      </div>

      <!-- Lista de programas -->
      <div v-if="activeItems.length > 0" class="grid gap-3">
        <article
          v-for="item in activeItems"
          :key="item.id"
          class="card group grid gap-4 p-4 transition hover:border-primary/30 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start sm:p-5"
        >
          <div class="flex items-center gap-2 rounded-brand-sm bg-bg/60 px-3 py-2 text-sm font-semibold text-primary sm:flex-col sm:items-start sm:justify-center sm:gap-1 sm:px-4 sm:py-3">
            <Clock3 class="h-4 w-4 shrink-0" />
            <span class="tabular-nums">{{ formatRange(item) }}</span>
          </div>

          <div class="min-w-0">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <h3 class="font-heading text-xl font-semibold text-ink">{{ item.show }}</h3>
                <p class="mt-1 flex items-center gap-1.5 text-sm text-muted">
                  <UserRound class="h-4 w-4 shrink-0 text-primary/80" />
                  <span class="truncate">{{ item.host }}</span>
                </p>
              </div>
              <span class="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                En vivo
              </span>
            </div>
            <p v-if="item.description" class="mt-3 text-sm leading-relaxed text-muted">
              {{ item.description }}
            </p>
          </div>
        </article>
      </div>

      <div
        v-else
        class="flex flex-col items-center justify-center gap-2 rounded-brand border border-dashed border-line px-6 py-14 text-center"
      >
        <CalendarDays class="h-8 w-8 text-muted" />
        <p class="font-medium text-ink/85">No hay programas cargados para este día</p>
        <p class="max-w-sm text-sm text-muted">Selecciona otro día o completa la parrilla desde la configuración de la emisora.</p>
      </div>
    </div>
  </section>
</template>
