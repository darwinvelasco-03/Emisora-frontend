/**
 * Traduce `ThemeConfig` a variables CSS y las aplica a un elemento del DOM.
 *  - En la vista pública se aplican a `document.documentElement` (:root).
 *  - En el editor se aplican como estilo inline al contenedor de la vista
 *    previa: las variables heredan hacia los componentes hijos y nunca tocan
 *    el tema persistido hasta que se guarda.
 */
import type { CSSProperties } from 'vue'
import { FONT_OPTIONS, type ThemeConfig } from '@/types/radio'

/** Variables que controla el tema (se eliminan al salir de la emisora). */
export const THEME_CSS_VARS = [
  '--color-primary',
  '--color-on-primary',
  '--color-secondary',
  '--color-accent',
  '--color-bg',
  '--color-surface',
  '--color-text',
  '--color-muted',
  '--font-heading',
  '--font-body',
  '--radius-brand',
  '--hero-overlay',
] as const

const HEX_SHORT = /^#?([0-9a-f]{3})$/i
const HEX_LONG = /^#?([0-9a-f]{6})$/i

/** Normaliza un color a `#rrggbb` en minúsculas. Devuelve null si no es un hex válido. */
export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim()
  const long = HEX_LONG.exec(trimmed)
  if (long) return `#${long[1].toLowerCase()}`
  const short = HEX_SHORT.exec(trimmed)
  if (short) {
    const [r, g, b] = short[1].toLowerCase().split('')
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return null
}

export function isValidHexColor(value: string): boolean {
  return normalizeHexColor(value) !== null
}

function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHexColor(hex) ?? '#000000'
  const int = Number.parseInt(normalized.slice(1), 16)
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255]
}

function relativeLuminance(hex: string): number {
  const channels = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

/** Color de texto legible (oscuro o blanco) para colocar sobre `background`. */
export function readableOnColor(background: string): string {
  return relativeLuminance(background) > 0.22 ? '#0b0b0f' : '#ffffff'
}

export function themeToCssVars(theme: ThemeConfig): Record<string, string> {
  const heading = FONT_OPTIONS[theme.headingFont] ?? FONT_OPTIONS['space-grotesk']
  const body = FONT_OPTIONS[theme.bodyFont] ?? FONT_OPTIONS.inter
  return {
    '--color-primary': theme.primary,
    '--color-on-primary': readableOnColor(theme.primary),
    '--color-secondary': theme.secondary,
    '--color-accent': theme.accent,
    '--color-bg': theme.background,
    '--color-surface': theme.surface,
    '--color-text': theme.text,
    '--color-muted': theme.muted,
    '--font-heading': heading.stack,
    '--font-body': body.stack,
    '--radius-brand': `${theme.radius}px`,
    '--hero-overlay': String(theme.heroOverlay),
  }
}

/** Objeto de estilo inline listo para `:style` en un contenedor (vista previa). */
export function themeToStyleObject(theme: ThemeConfig): CSSProperties {
  return themeToCssVars(theme) as unknown as CSSProperties
}

/** Sobrescribe las variables de tema en `element` (p. ej. document.documentElement). */
export function applyThemeToElement(element: HTMLElement, theme: ThemeConfig): void {
  const vars = themeToCssVars(theme)
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value)
}

/** Quita las variables inline para volver a los valores por defecto de main.css. */
export function resetThemeOnElement(element: HTMLElement): void {
  for (const name of THEME_CSS_VARS) element.style.removeProperty(name)
}
