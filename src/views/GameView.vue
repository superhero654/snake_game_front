<template>
  <div class="page" style="background: #111; min-height: 100vh">
    <GameCanvas
      :mode="mode"
      :difficulty="difficulty"
      @back-home="router.push('/')"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GameCanvas from '../components/GameCanvas.vue'

const route = useRoute()
const router = useRouter()

const mode = computed(() => route.query.mode || 'endless')
const difficulty = computed(() => route.query.difficulty || 'medium')
</script>
