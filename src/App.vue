<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition name="view-fade" mode="out-in">
      <component
        :is="Component"
        :key="route.name === 'station-public' ? `public:${String(route.params.stationSlug ?? '')}` : route.fullPath"
      />
    </Transition>
  </RouterView>
</template>
