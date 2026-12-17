import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './assets/main.css'
import { configureHttp } from '@/services/http'
import { useAuthStore } from '@/stores/authStore'
import { usePlayerStore } from '@/stores/playerStore'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)

const authStore = useAuthStore(pinia)
const playerStore = usePlayerStore(pinia)

// Interceptores globales del cliente HTTP:
//  - getToken: adjunta el JWT de la sesión en cada solicitud autenticada.
//  - onUnauthorized: si la API responde 401, cierra la sesión y vuelve al login.
configureHttp({
  getToken: () => authStore.token,
  onUnauthorized: () => {
    authStore.forceLogout()
    playerStore.reset()
    const current = router.currentRoute.value
    if (current.name !== 'login') {
      void router.replace({ name: 'login', query: { redirect: current.fullPath } })
    }
  },
})

// Restaura la sesión persistida antes de que el router evalúe los guards.
authStore.hydrate()

app.use(router)
app.mount('#app')
