<template>
  <div class="page mode-bg">
    <div class="page-overlay">
      <h1 class="page-title">选择模式</h1>

      <!-- Main mode selection (shown first) -->
      <div v-if="!subMode" class="menu-buttons">
        <MenuButton label="无尽模式" color="green" @click="startGame('endless')" />
        <MenuButton label="人机对战" color="blue" @click="subMode = 'ai'" />
        <MenuButton label="双人对战" color="orange" @click="startGame('two')" />
        <MenuButton label="返回主页" color="yellow" @click="router.push('/')" />
      </div>

      <!-- AI difficulty selection -->
      <div v-else class="menu-buttons">
        <p class="sub-title">选择难度</p>
        <MenuButton label="简单" color="green" @click="startGame('ai', 'easy')" />
        <MenuButton label="中等" color="yellow" @click="startGame('ai', 'medium')" />
        <MenuButton label="困难" color="red" @click="startGame('ai', 'hard')" />
        <MenuButton label="返回" color="blue" @click="subMode = null" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import MenuButton from '../components/MenuButton.vue'

const router = useRouter()
const subMode = ref(null)

function startGame(mode, difficulty) {
  const query = { mode }
  if (difficulty) query.difficulty = difficulty
  router.push({ path: '/game', query })
}
</script>
