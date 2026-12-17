<script setup lang="ts">
import { computed } from 'vue'
import { CalendarDays, Disc3, Headphones, Megaphone, Mic, Music2, Newspaper, Podcast, Radio } from 'lucide-vue-next'
import type { ServiceIcon, ServiceItem } from '@/types/radio'

const props = defineProps<{
  services: ServiceItem[]
  stationName: string
}>()

const iconMap: Record<ServiceIcon, typeof Mic> = {
  mic: Mic,
  headphones: Headphones,
  disc: Disc3,
  newspaper: Newspaper,
  podcast: Podcast,
  calendar: CalendarDays,
  megaphone: Megaphone,
  music: Music2,
  radio: Radio,
}

const items = computed(() => props.services)
</script>

<template>
  <section class="relative py-20 sm:py-24" aria-labelledby="services-title">
    <div class="section-shell">
      <div class="mb-12 max-w-2xl">
        <p class="eyebrow mb-4">
          <span class="h-px w-8 bg-primary/70"></span>
          Lo que hacemos
        </p>
        <h2 id="services-title" class="font-heading text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl text-balance">
          Más que una radio,
          <span class="text-primary">un equipo a tu servicio</span>
        </h2>
        <p class="mt-4 text-base leading-relaxed text-muted text-pretty">
          Desde {{ stationName }} llevamos tu mensaje, tu música y tus eventos con la calidad de una emisora profesional.
        </p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <article
          v-for="service in items"
          :key="service.id"
          class="group card relative overflow-hidden p-6 transition duration-300 hover:-translate-y-1 hover:border-primary/35 hover:bg-surface"
        >
          <div class="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-primary/10 blur-2xl transition duration-300 group-hover:bg-primary/20"></div>
          <div class="icon-tile mb-5">
            <component :is="iconMap[service.icon] ?? Radio" class="h-5 w-5" :stroke-width="2" />
          </div>
          <h3 class="font-heading text-xl font-semibold text-ink">{{ service.title }}</h3>
          <p class="mt-2 text-sm leading-relaxed text-muted">{{ service.description }}</p>
        </article>
      </div>
    </div>
  </section>
</template>
