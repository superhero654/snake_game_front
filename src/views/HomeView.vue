<template>
  <div class="page">
    <div class="page-overlay">
      <!-- CSS-only snake icon -->
      <div class="snake-icon"></div>

      <h1 class="page-title">贪吃蛇大作战</h1>
      <p v-if="auth.user" class="welcome-text">
        欢迎回来，{{ auth.user.username }}
      </p>

      <div class="menu-buttons">
        <MenuButton label="开始游戏" color="green" @click="router.push('/mode-select')" />
        <MenuButton label="排行榜" color="gold" @click="router.push('/leaderboard')" />
        <MenuButton label="退出登录" color="violet" @click="handleLogout" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import MenuButton from '../components/MenuButton.vue'

const router = useRouter()
const auth = useAuthStore()

function handleLogout() {
  auth.logout()
  router.push('/login')
}
</script>
