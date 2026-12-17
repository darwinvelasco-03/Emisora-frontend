<script setup lang="ts">
import { computed } from 'vue'
import { Quote } from 'lucide-vue-next'
import type { BioContent } from '@/types/radio'

const props = defineProps<{
  bio: BioContent
  stationName: string
}>()

const highlights = computed(() => props.bio.highlights.slice(0, 4))
const paragraphs = computed(() => props.bio.paragraphs.filter((p) => p.trim().length > 0))
</script>

<template>
  <section class="relative overflow-hidden py-20 sm:py-24" aria-labelledby="bio-title">
    <div class="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-radial-hero opacity-60"></div>

    <div class="section-shell relative grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
      <!-- Imagen / bloque visual -->
      <div class="relative">
        <div class="absolute -left-4 -top-4 h-24 w-24 rounded-brand border border-primary/25 bg-primary/10"></div>
        <div class="absolute -bottom-4 -right-4 h-32 w-32 rounded-full bg-accent/15 blur-2xl"></div>

        <div class="relative overflow-hidden rounded-[calc(var(--radius-brand)*1.3)] border border-line bg-surface shadow-panel">
          <img
            v-if="bio.imageUrl"
            :src="bio.imageUrl"
            :alt="`Equipo de ${stationName}`"
            class="aspect-[4/5] w-full object-cover"
            loading="lazy"
            decoding="async"
          />
          <div
            v-else
            class="flex aspect-[4/5] w-full items-center justify-center bg-gradient-to-br from-primary/20 via-surface to-bg p-10"
          >
            <div class="text-center">
              <p class="font-heading text-7xl font-extrabold text-primary/20 sm:text-8xl">ON<br />AIR</p>
              <p class="mt-4 text-sm text-muted">Agrega una imagen desde la configuración de la emisora.</p>
            </div>
          </div>
        </div>

        <div class="absolute -bottom-5 left-5 right-5 rounded-brand border border-line bg-bg/85 p-4 shadow-panel backdrop-blur sm:left-6 sm:right-auto sm:max-w-xs">
          <div class="flex items-start gap-3">
            <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Quote class="h-4 w-4" />
            </span>
            <p class="text-sm leading-relaxed text-ink/85">
              <span class="font-semibold text-primary">{{ stationName }}</span>, en vivo y cerca de su gente.
            </p>
          </div>
        </div>
      </div>

      <!-- Texto -->
      <div class="pt-4 lg:pt-0">
        <p class="eyebrow mb-4">
          <span class="h-px w-8 bg-primary/70"></span>
          Nuestra historia
        </p>
        <h2 id="bio-title" class="font-heading text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl text-balance">
          {{ bio.headline }}
        </h2>

        <div class="mt-6 space-y-4">
          <p
            v-for="(paragraph, index) in paragraphs"
            :key="index"
            class="text-base leading-relaxed text-muted text-pretty"
          >
            {{ paragraph }}
          </p>
        </div>

        <dl v-if="highlights.length > 0" class="mt-10 grid grid-cols-3 gap-4 border-t border-line pt-8">
          <div v-for="highlight in highlights" :key="highlight.label">
            <dt class="text-xs font-semibold uppercase tracking-wider text-muted">{{ highlight.label }}</dt>
            <dd class="mt-2 font-heading text-3xl font-bold text-primary sm:text-4xl">{{ highlight.value }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>
