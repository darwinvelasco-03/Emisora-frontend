<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, KeyRound, LoaderCircle, Mail, Radio } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/authStore'
import { useStationStore } from '@/stores/stationStore'
import { resolvePostLoginRoute } from '@/router'
import { ApiError } from '@/services/http'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const stationStore = useStationStore()

const email = ref('mateo@hermano.fm')
const password = ref('demo1234')
const showPassword = ref(false)
const submitting = ref(false)
const formError = ref<string | null>(null)

const demos = [
  { label: 'Dueño Hermano FM', email: 'mateo@hermano.fm', password: 'demo1234' },
  { label: 'Dueño Darwin Radio', email: 'valeria@darwin.radio', password: 'demo1234' },
  { label: 'Super Admin', email: 'admin@emisoras.app', password: 'admin1234' },
] as const

onMounted(async () => {
  if (!stationStore.listLoaded) await stationStore.fetchStations()
})

function fillDemo(demo: (typeof demos)[number]): void {
  email.value = demo.email
  password.value = demo.password
  formError.value = null
}

async function submit(): Promise<void> {
  formError.value = null
  if (!email.value.trim() || !password.value) {
    formError.value = 'Ingresa tu correo y contraseña.'
    return
  }
  submitting.value = true
  try {
    await auth.login({ email: email.value, password: password.value })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : null
    if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
      await router.replace(redirect)
      return
    }
    const destination = await resolvePostLoginRoute()
    await router.replace(destination)
  } catch (caught) {
    formError.value = ApiError.from(caught).message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg px-4 py-10">
    <div class="pointer-events-none absolute inset-0 bg-radial-hero opacity-80"></div>
    <div class="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-primary/15 blur-3xl"></div>
    <div class="pointer-events-none absolute -right-16 bottom-10 h-72 w-72 rounded-full bg-accent/10 blur-3xl"></div>

    <div class="relative grid w-full max-w-5xl overflow-hidden rounded-[calc(var(--radius-brand)*1.5)] border border-line bg-surface/50 shadow-panel backdrop-blur-xl lg:grid-cols-2">
      <!-- Panel marca -->
      <div class="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-gradient-to-br from-primary/20 via-surface to-bg p-10 lg:flex">
        <div>
          <div class="inline-flex items-center gap-3">
            <span class="flex h-11 w-11 items-center justify-center rounded-brand-sm bg-primary text-on-primary shadow-glow">
              <Radio class="h-5 w-5" />
            </span>
            <span class="font-heading text-xl font-bold tracking-tight text-ink">Emisora</span>
          </div>

          <p class="eyebrow mt-16 mb-4">
            <span class="h-px w-8 bg-primary/70"></span>
            Panel multi-estación
          </p>
          <h1 class="max-w-md font-heading text-4xl font-extrabold leading-[0.95] tracking-tight text-ink xl:text-5xl">
            Tu radio,
            <span class="text-primary">tu identidad.</span>
          </h1>
          <p class="mt-5 max-w-sm text-base leading-relaxed text-muted">
            Inicia sesión para personalizar el portafolio de tu emisora, cambiar colores y tipografías y publicar en vivo sin tocar código.
          </p>
        </div>

        <div class="space-y-3 text-sm text-muted">
          <p class="flex items-center gap-2"><span class="h-1.5 w-1.5 rounded-full bg-primary"></span>Un panel por emisora, aislado y seguro.</p>
          <p class="flex items-center gap-2"><span class="h-1.5 w-1.5 rounded-full bg-primary"></span>Vista previa en tiempo real antes de publicar.</p>
          <p class="flex items-center gap-2"><span class="h-1.5 w-1.5 rounded-full bg-primary"></span>Tema aplicado por variables CSS, sin recompilar.</p>
        </div>
      </div>

      <!-- Formulario -->
      <div class="flex flex-col justify-center p-6 sm:p-10">
        <div class="mx-auto w-full max-w-md">
          <div class="mb-8 flex items-center gap-3 lg:hidden">
            <span class="flex h-10 w-10 items-center justify-center rounded-brand-sm bg-primary text-on-primary shadow-glow">
              <Radio class="h-5 w-5" />
            </span>
            <span class="font-heading text-lg font-bold text-ink">Emisora</span>
          </div>

          <p class="eyebrow mb-3">Acceso de dueños</p>
          <h2 class="font-heading text-3xl font-bold tracking-tight text-ink">Iniciar sesión</h2>
          <p class="mt-2 text-sm leading-relaxed text-muted">
            Entra para administrar el portafolio de tu estación.
          </p>

          <form class="mt-8 space-y-4" @submit.prevent="submit">
            <label class="block">
              <span class="field-label"><span>Correo electrónico</span></span>
              <div class="relative">
                <Mail class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  v-model="email"
                  type="email"
                  autocomplete="username"
                  class="field-input pl-10"
                  placeholder="tu@correo.com"
                  required
                />
              </div>
            </label>

            <label class="block">
              <span class="field-label">
                <span>Contraseña</span>
                <button type="button" class="font-normal normal-case tracking-normal text-primary hover:underline" @click="showPassword = !showPassword">
                  {{ showPassword ? 'Ocultar' : 'Mostrar' }}
                </button>
              </span>
              <div class="relative">
                <KeyRound class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  class="field-input pl-10"
                  placeholder="••••••••"
                  required
                />
              </div>
            </label>

            <p v-if="formError" class="rounded-brand-sm border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
              {{ formError }}
            </p>

            <button type="submit" class="btn btn-primary w-full" :disabled="submitting">
              <LoaderCircle v-if="submitting" class="h-4 w-4 animate-spin" />
              <ArrowRight v-else class="h-4 w-4" />
              {{ submitting ? 'Entrando…' : 'Entrar al panel' }}
            </button>
          </form>

          <div class="mt-8 border-t border-line pt-6">
            <p class="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Accesos de demostración</p>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="demo in demos"
                :key="demo.email"
                type="button"
                class="rounded-full border border-line bg-bg/40 px-3 py-1.5 text-xs font-medium text-muted transition hover:border-primary/40 hover:text-ink"
                @click="fillDemo(demo)"
              >
                {{ demo.label }}
              </button>
            </div>
            <p class="mt-3 text-xs leading-relaxed text-muted/80">
              El login usa un backend mock local (localStorage) cuando no hay <code class="rounded bg-bg/70 px-1 text-ink/70">VITE_API_URL</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
