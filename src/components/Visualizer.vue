<script setup lang="ts">
/**
 * Visualizador de ondas (barras o línea) dibujado en <canvas>.
 * Los streams Icecast suelen venir de otro origen (sin CORS), por lo que no se
 * usa Web Audio AnalyserNode: las formas son simuladas y reactivas a `active`.
 * Los colores se leen de las variables CSS del tema (--color-primary/accent),
 * así el visualizador cambia junto con el tema sin recompilar.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    active?: boolean
    bars?: number
    height?: number
    variant?: 'bars' | 'wave'
    rounded?: boolean
  }>(),
  { active: false, bars: 24, height: 40, variant: 'bars', rounded: true },
)

const canvasRef = ref<HTMLCanvasElement | null>(null)

let ctx: CanvasRenderingContext2D | null = null
let rafId = 0
let resizeObserver: ResizeObserver | null = null
let drawWidth = 0
let drawHeight = 0
let dpr = 1
let phase = 0
let lastFrame = 0
let lastColorRead = 0
let primary = '#f97316'
let accent = '#fbbf24'
let levels: number[] = []
let seeds: number[] = []
let reducedMotion = false

function seedFor(index: number): number {
  const value = Math.sin((index + 1) * 12.9898) * 43758.5453
  return value - Math.floor(value)
}

function initLevels(): void {
  seeds = Array.from({ length: props.bars }, (_, index) => seedFor(index))
  levels = Array.from({ length: props.bars }, (_, index) => 0.1 + seeds[index] * 0.12)
}

function readColors(now: number): void {
  if (lastColorRead !== 0 && now - lastColorRead < 400) return
  lastColorRead = now
  const canvas = canvasRef.value
  if (!canvas) return
  const styles = getComputedStyle(canvas)
  primary = styles.getPropertyValue('--color-primary').trim() || primary
  accent = styles.getPropertyValue('--color-accent').trim() || accent
}

function resize(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  drawWidth = Math.max(1, Math.floor(rect.width))
  drawHeight = Math.max(1, Math.floor(rect.height))
  canvas.width = Math.floor(drawWidth * dpr)
  canvas.height = Math.floor(drawHeight * dpr)
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

/** Nivel objetivo (0..1) de cada barra: orgánico cuando suena, casi plano en pausa. */
function targetLevel(index: number, seconds: number): number {
  const seed = seeds[index] ?? 0
  if (!props.active) {
    return 0.08 + 0.05 * (0.5 + 0.5 * Math.sin(seconds * 1.4 + index * 0.55))
  }
  const a = Math.sin(seconds * 2.3 + index * 0.62 + seed * 6.28)
  const b = Math.sin(seconds * 4.1 + index * 1.37 + seed * 2.1)
  const c = Math.sin(seconds * 0.9 + index * 0.21)
  const center = 1 - Math.abs(index - (props.bars - 1) / 2) / ((props.bars + 1) / 2)
  const envelope = 0.55 + 0.45 * center
  const raw = 0.46 + 0.3 * a + 0.18 * b + 0.16 * c
  return Math.min(1, Math.max(0.08, raw * envelope + 0.04))
}

function drawBars(): void {
  if (!ctx) return
  const gap = Math.max(2, (drawWidth / props.bars) * 0.38)
  const barWidth = Math.max(1.5, (drawWidth - gap * (props.bars - 1)) / props.bars)
  const gradient = ctx.createLinearGradient(0, 0, 0, drawHeight)
  gradient.addColorStop(0, accent)
  gradient.addColorStop(1, primary)
  ctx.fillStyle = gradient
  const radius = props.rounded ? Math.min(barWidth / 2, 4) : 0
  for (let i = 0; i < props.bars; i++) {
    const level = levels[i] ?? 0.1
    const barHeight = Math.max(2, level * drawHeight)
    const x = i * (barWidth + gap)
    const y = drawHeight - barHeight
    ctx.beginPath()
    if (radius > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(x, y, barWidth, barHeight, radius)
    else ctx.rect(x, y, barWidth, barHeight)
    ctx.fill()
  }
}

function drawWave(): void {
  if (!ctx) return
  const gradient = ctx.createLinearGradient(0, 0, drawWidth, 0)
  gradient.addColorStop(0, primary)
  gradient.addColorStop(0.5, accent)
  gradient.addColorStop(1, primary)
  const mid = drawHeight / 2

  // Línea central tenue de referencia.
  ctx.strokeStyle = `color-mix(in srgb, ${primary} 22%, transparent)`
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, mid)
  ctx.lineTo(drawWidth, mid)
  ctx.stroke()

  // Onda: la amplitud de cada barra se alterna alrededor del centro.
  ctx.strokeStyle = gradient
  ctx.lineWidth = Math.max(1.6, drawHeight / 22)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.shadowColor = primary
  ctx.shadowBlur = 10
  ctx.beginPath()
  const count = Math.max(2, props.bars)
  for (let i = 0; i < count; i++) {
    const x = (i / (count - 1)) * drawWidth
    const level = levels[i] ?? 0.1
    const sign = i % 2 === 0 ? 1 : -1
    const wobble = Math.sin(i * 1.7 + phase * 1.4)
    const y = mid + sign * level * mid * 0.9 * (0.65 + 0.35 * wobble)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.shadowBlur = 0
}

function render(): void {
  if (!ctx || drawWidth === 0 || drawHeight === 0) return
  ctx.clearRect(0, 0, drawWidth, drawHeight)
  if (props.variant === 'wave') drawWave()
  else drawBars()
}

function renderStatic(): void {
  if (!ctx || drawWidth === 0 || drawHeight === 0) return
  readColors(performance.now())
  for (let i = 0; i < props.bars; i++) levels[i] = targetLevel(i, 1.2)
  render()
}

function frame(now: number): void {
  rafId = requestAnimationFrame(frame)
  const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016
  lastFrame = now
  if (!ctx || drawWidth === 0 || drawHeight === 0) return

  readColors(now)
  phase += dt * (props.active ? 2.2 : 0.5)
  const seconds = now / 1000
  const smoothing = 1 - Math.exp(-dt * (props.active ? 9 : 4))
  for (let i = 0; i < props.bars; i++) {
    const current = levels[i] ?? 0.1
    levels[i] = current + (targetLevel(i, seconds) - current) * smoothing
  }
  render()
}

function start(): void {
  cancelAnimationFrame(rafId)
  if (reducedMotion) {
    renderStatic()
    return
  }
  lastFrame = 0
  lastColorRead = 0
  rafId = requestAnimationFrame(frame)
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  ctx = canvas.getContext('2d')
  reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  initLevels()
  resize()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      resize()
      if (reducedMotion) renderStatic()
    })
    resizeObserver.observe(canvas)
  }
  start()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId)
  resizeObserver?.disconnect()
  resizeObserver = null
  ctx = null
})

watch(
  () => props.bars,
  () => {
    initLevels()
    if (reducedMotion) renderStatic()
  },
)

watch(
  () => [props.active, props.variant] as const,
  () => {
    if (reducedMotion) renderStatic()
  },
)
</script>

<template>
  <canvas ref="canvasRef" class="block w-full" :style="{ height: `${height}px` }" aria-hidden="true"></canvas>
</template>
