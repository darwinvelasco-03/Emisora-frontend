<script setup lang="ts">
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical } from 'lucide-vue-next'
import { SECTION_DESCRIPTIONS, SECTION_LABELS, type SectionConfig, type SectionType } from '@/types/radio'

defineProps<{
  sections: SectionConfig[]
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle', id: SectionType): void
  (e: 'move', id: SectionType, direction: -1 | 1): void
}>()
</script>

<template>
  <section>
    <div class="mb-3">
      <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
        <GripVertical class="h-4 w-4 text-primary" />
        Secciones del sitio
      </h3>
      <p class="mt-1 text-xs leading-relaxed text-muted">
        Activa, oculta o reordena las secciones. Los cambios se ven en la vista previa y se publican al guardar.
      </p>
    </div>

    <ul class="space-y-2">
      <li
        v-for="(section, index) in sections"
        :key="section.id"
        class="flex items-center gap-3 rounded-brand-sm border p-3 transition"
        :class="section.visible ? 'border-line bg-bg/40' : 'border-line/60 bg-bg/20 opacity-70'"
      >
        <div class="flex min-w-0 flex-1 items-start gap-3">
          <span class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface2 text-[11px] font-bold text-muted">
            {{ index + 1 }}
          </span>
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink">{{ SECTION_LABELS[section.id] }}</p>
            <p class="mt-0.5 text-xs leading-relaxed text-muted">{{ SECTION_DESCRIPTIONS[section.id] }}</p>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            class="icon-btn"
            :aria-label="section.visible ? `Ocultar ${SECTION_LABELS[section.id]}` : `Mostrar ${SECTION_LABELS[section.id]}`"
            :title="section.visible ? 'Ocultar' : 'Mostrar'"
            :disabled="disabled"
            @click="emit('toggle', section.id)"
          >
            <Eye v-if="section.visible" class="h-4 w-4" />
            <EyeOff v-else class="h-4 w-4" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :aria-label="`Subir ${SECTION_LABELS[section.id]}`"
            title="Subir"
            :disabled="disabled || index === 0"
            @click="emit('move', section.id, -1)"
          >
            <ArrowUp class="h-4 w-4" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :aria-label="`Bajar ${SECTION_LABELS[section.id]}`"
            title="Bajar"
            :disabled="disabled || index === sections.length - 1"
            @click="emit('move', section.id, 1)"
          >
            <ArrowDown class="h-4 w-4" />
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
