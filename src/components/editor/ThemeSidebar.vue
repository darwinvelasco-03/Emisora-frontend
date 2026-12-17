<script setup lang="ts">
import { computed } from 'vue'
import { Image, Palette, RotateCcw, Type as TypeIcon } from 'lucide-vue-next'
import { FONT_OPTIONS, FONT_KEYS, THEME_PRESETS, type FontKey, type ThemeConfig } from '@/types/radio'
import { normalizeHexColor } from '@/composables/useStationTheme'

const props = defineProps<{
  theme: ThemeConfig
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<ThemeConfig>): void
  (e: 'apply-preset', presetId: string): void
  (e: 'reset'): void
}>()

const fontOptions = computed(() => FONT_KEYS.map((key) => FONT_OPTIONS[key]))

const colorFields: Array<{ key: keyof ThemeConfig; label: string; hint: string }> = [
  { key: 'primary', label: 'Primario', hint: 'Botones, enlaces y acentos.' },
  { key: 'secondary', label: 'Secundario', hint: 'Gradientes y detalles de apoyo.' },
  { key: 'accent', label: 'Acento', hint: 'Realces y visualizador.' },
  { key: 'background', label: 'Fondo', hint: 'Fondo general del sitio.' },
  { key: 'surface', label: 'Superficie', hint: 'Tarjetas y paneles.' },
  { key: 'text', label: 'Texto', hint: 'Texto principal.' },
  { key: 'muted', label: 'Texto suave', hint: 'Texto secundario.' },
]

function update<K extends keyof ThemeConfig>(key: K, value: ThemeConfig[K]): void {
  emit('update', { [key]: value } as Partial<ThemeConfig>)
}

function onColorInput(key: keyof ThemeConfig, event: Event): void {
  const target = event.target as HTMLInputElement
  const normalized = normalizeHexColor(target.value)
  if (normalized) update(key, normalized as ThemeConfig[typeof key])
}

function onTextColorInput(key: keyof ThemeConfig, event: Event): void {
  const target = event.target as HTMLInputElement
  const normalized = normalizeHexColor(target.value)
  if (normalized) update(key, normalized as ThemeConfig[typeof key])
}

function onFontChange(field: 'headingFont' | 'bodyFont', event: Event): void {
  const value = (event.target as HTMLSelectElement).value as FontKey
  update(field, value)
}

function onNumberInput(key: 'radius' | 'heroOverlay', event: Event, scale = 1): void {
  const raw = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(raw)) return
  update(key, (raw / scale) as ThemeConfig[typeof key])
}

function onTextInput(key: 'brandName' | 'logoUrl' | 'heroImageUrl', event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  if (key === 'brandName') update('brandName', raw.slice(0, 40))
  else update(key, (raw.trim() || null) as ThemeConfig[typeof key])
}
</script>

<template>
  <div class="space-y-6">
    <!-- Presets -->
    <section>
      <div class="mb-3 flex items-center justify-between gap-3">
        <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
          <Palette class="h-4 w-4 text-primary" />
          Paletas rápidas
        </h3>
        <button type="button" class="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-ink" :disabled="disabled" @click="emit('reset')">
          <RotateCcw class="h-3.5 w-3.5" />
          Restablecer
        </button>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="preset in THEME_PRESETS"
          :key="preset.id"
          type="button"
          class="group rounded-brand-sm border border-line bg-bg/40 p-2.5 text-left transition hover:border-primary/45 hover:bg-bg/70 disabled:opacity-50"
          :disabled="disabled"
          @click="emit('apply-preset', preset.id)"
        >
          <div class="mb-2 flex gap-1">
            <span
              v-for="(color, i) in preset.swatch"
              :key="i"
              class="h-4 w-4 rounded-full ring-1 ring-white/10"
              :style="{ backgroundColor: color }"
            ></span>
          </div>
          <span class="block text-xs font-medium text-ink/85 group-hover:text-ink">{{ preset.name }}</span>
        </button>
      </div>
    </section>

    <!-- Colores -->
    <section>
      <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
        <span class="h-1.5 w-1.5 rounded-full bg-primary"></span>
        Colores
      </h3>
      <div class="space-y-3">
        <label v-for="field in colorFields" :key="String(field.key)" class="block">
          <div class="field-label">
            <span>{{ field.label }}</span>
            <span class="font-mono text-[10px] font-normal normal-case tracking-normal text-muted/80">{{ theme[field.key] }}</span>
          </div>
          <div class="flex items-center gap-2">
            <input
              type="color"
              :value="normalizeHexColor(String(theme[field.key])) ?? '#000000'"
              class="h-10 w-12 shrink-0 cursor-pointer rounded-brand-sm border border-line bg-transparent p-1"
              :disabled="disabled"
              @input="onColorInput(field.key, $event)"
            />
            <input
              type="text"
              :value="String(theme[field.key])"
              maxlength="7"
              spellcheck="false"
              class="field-input font-mono uppercase"
              :disabled="disabled"
              @change="onTextColorInput(field.key, $event)"
            />
          </div>
        </label>
      </div>
    </section>

    <!-- Tipografías -->
    <section>
      <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
        <TypeIcon class="h-4 w-4 text-primary" />
        Tipografías
      </h3>
      <div class="space-y-3">
        <label class="block">
          <span class="field-label"><span>Títulos</span></span>
          <select class="field-input" :value="theme.headingFont" :disabled="disabled" @change="onFontChange('headingFont', $event)">
            <option v-for="font in fontOptions" :key="font.key" :value="font.key">
              {{ font.label }} ({{ font.category === 'serif' ? 'serif' : font.category === 'display' ? 'display' : 'sans' }})
            </option>
          </select>
          <p class="field-hint" :style="{ fontFamily: FONT_OPTIONS[theme.headingFont]?.stack }">Así se verán los títulos de tu emisora.</p>
        </label>
        <label class="block">
          <span class="field-label"><span>Cuerpo</span></span>
          <select class="field-input" :value="theme.bodyFont" :disabled="disabled" @change="onFontChange('bodyFont', $event)">
            <option v-for="font in fontOptions" :key="font.key" :value="font.key">
              {{ font.label }} ({{ font.category === 'serif' ? 'serif' : font.category === 'display' ? 'display' : 'sans' }})
            </option>
          </select>
          <p class="field-hint" :style="{ fontFamily: FONT_OPTIONS[theme.bodyFont]?.stack }">Este texto usa la tipografía de cuerpo seleccionada.</p>
        </label>
      </div>
    </section>

    <!-- Forma y portada -->
    <section>
      <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
        <Image class="h-4 w-4 text-primary" />
        Marca y portada
      </h3>
      <div class="space-y-4">
        <label class="block">
          <div class="field-label"><span>Nombre de marca</span><span class="font-normal normal-case tracking-normal text-muted/80">{{ theme.brandName.length }}/40</span></div>
          <input type="text" class="field-input" :value="theme.brandName" maxlength="40" placeholder="Mi Radio" :disabled="disabled" @input="onTextInput('brandName', $event)" />
        </label>

        <label class="block">
          <span class="field-label"><span>URL del logo (opcional)</span></span>
          <input type="url" class="field-input" :value="theme.logoUrl ?? ''" placeholder="https://..." :disabled="disabled" @change="onTextInput('logoUrl', $event)" />
          <p class="field-hint">Pega una URL https:// o déjalo vacío para usar el ícono.</p>
        </label>

        <label class="block">
          <span class="field-label"><span>Imagen de portada (URL)</span></span>
          <input type="url" class="field-input" :value="theme.heroImageUrl ?? ''" placeholder="https://..." :disabled="disabled" @change="onTextInput('heroImageUrl', $event)" />
          <p class="field-hint">Se muestra en el hero. Usa una imagen horizontal de buena calidad.</p>
        </label>

        <label class="block">
          <div class="field-label"><span>Oscurecer portada</span><span class="tabular-nums text-ink/80">{{ Math.round(theme.heroOverlay * 100) }}%</span></div>
          <input
            type="range"
            min="0"
            max="90"
            step="1"
            class="range-input w-full"
            :value="Math.round(theme.heroOverlay * 100)"
            :style="{ '--range-progress': `${Math.round((theme.heroOverlay / 0.9) * 100)}%` }"
            :disabled="disabled"
            @input="onNumberInput('heroOverlay', $event, 100)"
          />
        </label>

        <label class="block">
          <div class="field-label"><span>Radio de bordes</span><span class="tabular-nums text-ink/80">{{ theme.radius }} px</span></div>
          <input
            type="range"
            min="0"
            max="32"
            step="1"
            class="range-input w-full"
            :value="theme.radius"
            :style="{ '--range-progress': `${Math.round((theme.radius / 32) * 100)}%` }"
            :disabled="disabled"
            @input="onNumberInput('radius', $event)"
          />
          <p class="field-hint">0 = esquinas rectas, 32 = muy redondeado.</p>
        </label>
      </div>
    </section>
  </div>
</template>
