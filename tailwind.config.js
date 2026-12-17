/**
 * Todos los colores de marca se resuelven en tiempo de ejecución contra
 * variables CSS (--color-*). Así el tema de cada emisora se cambia sin
 * recompilar Tailwind: basta con sobrescribir las variables en :root o en
 * un contenedor (vista previa del editor).
 *
 * `token()` envuelve la variable en color-mix() para que funcionen los
 * modificadores de opacidad de Tailwind (p. ej. bg-primary/15).
 */
const token = (name) => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,ts}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: token('--color-primary'),
        'on-primary': 'var(--color-on-primary)',
        secondary: token('--color-secondary'),
        accent: token('--color-accent'),
        bg: token('--color-bg'),
        surface: token('--color-surface'),
        surface2: 'var(--color-surface-2)',
        ink: token('--color-text'),
        muted: token('--color-muted'),
        line: 'var(--color-border)',
        danger: token('--color-danger'),
        success: token('--color-success'),
      },
      fontFamily: {
        sans: ['var(--font-body)'],
        heading: ['var(--font-heading)'],
      },
      borderRadius: {
        brand: 'var(--radius-brand)',
        'brand-sm': 'calc(var(--radius-brand) * 0.55)',
        'brand-lg': 'calc(var(--radius-brand) * 1.5)',
      },
      boxShadow: {
        glow: '0 0 0 1px color-mix(in srgb, var(--color-primary) 35%, transparent), 0 18px 50px -12px color-mix(in srgb, var(--color-primary) 45%, transparent)',
        panel: '0 24px 60px -24px rgb(0 0 0 / 0.65)',
      },
      keyframes: {
        'live-ping': {
          '0%': { transform: 'scale(1)', opacity: '0.8' },
          '80%, 100%': { transform: 'scale(2.4)', opacity: '0' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'toast-in': {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      animation: {
        'live-ping': 'live-ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite',
        'fade-up': 'fade-up 0.55s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.35s ease-out both',
        'float-slow': 'float-slow 7s ease-in-out infinite',
        'spin-slow': 'spin 16s linear infinite',
        'toast-in': 'toast-in 0.25s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
}
