/**
 * Rutas y guards de la plataforma.
 *
 *  /                       → redirige a la primera emisora del catálogo
 *  /login                  → login único de dueños (solo invitados)
 *  /admin/:stationSlug     → panel privado (sesión + propiedad de la emisora)
 *  /:stationSlug           → portafolio público dinámico de la emisora
 *
 * Los guards son la primera barrera de aislamiento multi-tenant en el cliente;
 * la API (real o mock) vuelve a comprobar la propiedad en cada escritura.
 */
import { createRouter, createWebHistory, type RouteLocationRaw, type RouteRecordRaw } from 'vue-router'
import { defineComponent, h } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { normalizeStationSlug, useStationStore } from '@/stores/stationStore'

declare module 'vue-router' {
  interface RouteMeta {
    /** Exige sesión válida; si no la hay redirige a /login. */
    requiresAuth?: boolean
    /** Solo para invitados (login); si ya hay sesión redirige al panel. */
    guestOnly?: boolean
    /** La vista pública carga la emisora indicada en :stationSlug. */
    requiresStation?: boolean
    /** Exige sesión + ser dueño de :stationSlug o SUPER_ADMIN. */
    requiresStationOwnership?: boolean
    title?: string
  }
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    beforeEnter: async () => {
      const stationStore = useStationStore()
      await stationStore.fetchStations()
      const first = stationStore.stations[0]
      if (first) return { name: 'station-public', params: { stationSlug: first.slug } }
      return { name: 'login' }
    },
    component: defineComponent({ name: 'HomeRedirect', setup: () => () => h('div') }),
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guestOnly: true, title: 'Iniciar sesión' },
  },
  {
    path: '/admin/:stationSlug',
    name: 'station-admin',
    component: () => import('@/views/AdminDashboardView.vue'),
    props: true,
    meta: { requiresAuth: true, requiresStationOwnership: true },
  },
  {
    path: '/admin/:stationSlug/library',
    name: 'station-admin-library',
    component: () => import('@/views/admin/LibraryView.vue'),
    props: true,
    meta: { requiresAuth: true, requiresStationOwnership: true },
  },
  {
    path: '/admin/:stationSlug/playlist',
    name: 'station-admin-playlist',
    component: () => import('@/views/admin/PlaylistView.vue'),
    props: true,
    meta: { requiresAuth: true, requiresStationOwnership: true },
  },
  {
    path: '/:stationSlug',
    name: 'station-public',
    component: () => import('@/views/StationPublicView.vue'),
    props: true,
    meta: { requiresStation: true },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

/**
 * Destino tras iniciar sesión (o al visitar /login con sesión activa):
 * dueño → panel de su emisora; SUPER_ADMIN → panel de la primera emisora.
 */
export async function resolvePostLoginRoute(): Promise<RouteLocationRaw> {
  const auth = useAuthStore()
  const stationStore = useStationStore()
  const user = auth.user
  if (!user) return { name: 'login' }

  if (!stationStore.listLoaded) await stationStore.fetchStations()
  const stations = stationStore.stations

  if (user.role === 'SUPER_ADMIN') {
    const first = stations[0]
    return first ? { name: 'station-admin', params: { stationSlug: first.slug } } : { name: 'home' }
  }
  const owned = stations.find((station) => station.ownerId === user.id)
  return owned ? { name: 'station-admin', params: { stationSlug: owned.slug } } : { name: 'home' }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 24, behavior: 'smooth' }
    if (to.path !== from.path) return { top: 0 }
    return undefined
  },
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  const stationStore = useStationStore()

  // Restaura la sesión desde localStorage antes de evaluar cualquier guard.
  auth.hydrate()

  // 1) Rutas privadas: sin sesión válida → /login recordando el destino.
  if (to.meta.requiresAuth) {
    const hasSession = await auth.ensureSession()
    if (!hasSession) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
  }

  // 2) Login: si ya hay sesión, cada usuario va a su panel.
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return resolvePostLoginRoute()
  }

  // 3) Portafolio público: precarga la emisora del slug (o deja que la vista muestre "no encontrada").
  if (to.meta.requiresStation) {
    const slug = normalizeStationSlug(String(to.params.stationSlug ?? ''))
    if (SLUG_PATTERN.test(slug)) {
      stationStore.error = null
      await stationStore.loadStation(slug)
    }
    return true
  }

  // 4) Panel privado: la emisora debe existir y pertenecer al usuario (o ser SUPER_ADMIN).
  if (to.meta.requiresStationOwnership) {
    const slug = normalizeStationSlug(String(to.params.stationSlug ?? ''))
    if (!SLUG_PATTERN.test(slug)) {
      return { name: 'station-public', params: { stationSlug: slug || 'no-encontrada' } }
    }
    stationStore.error = null
    const station = await stationStore.loadStation(slug)
    if (!station) {
      // Inexistente o error de red: la vista pública explica el estado sin filtrar el panel.
      return { name: 'station-public', params: { stationSlug: slug } }
    }
    if (!auth.canManageStation(station)) {
      return { name: 'station-public', params: { stationSlug: slug }, query: { acceso: 'denegado' } }
    }
  }

  return true
})

export default router
