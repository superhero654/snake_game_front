<template>
  <div class="page">
    <div class="page-overlay">
      <!-- CSS-only snake icon -->
      <div class="snake-icon"></div>

      <h1 class="page-title">{{ isRegister ? '创建账号' : '欢迎回来' }}</h1>
      <p class="welcome-text">
        {{ isRegister ? '加入贪吃蛇大作战' : '登录以继续游戏' }}
      </p>

      <form class="login-card" @submit.prevent="handleSubmit">
        <div class="form-group">
          <label for="username">用户名</label>
          <input
            id="username"
            v-model="username"
            type="text"
            maxlength="20"
            autocomplete="username"
            placeholder="输入用户名"
          />
        </div>
        <div class="form-group">
          <label for="password">密码</label>
          <input
            id="password"
            v-model="password"
            type="password"
            maxlength="20"
            autocomplete="current-password"
            placeholder="输入密码"
          />
        </div>

        <p v-if="message && !isSuccessMsg" class="form-message error">{{ message }}</p>
        <p v-else-if="message" class="form-message success">{{ message }}</p>
        <p v-else class="form-message"></p>

        <div class="form-actions">
          <button type="submit" class="menu-btn green" :disabled="loading">
            {{ loading ? '处理中...' : (isRegister ? '注册' : '登录') }}
          </button>
          <button type="button" class="menu-btn cyan" @click="toggleMode">
            {{ isRegister ? '已有账号？去登录' : '没有账号？去注册' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const auth = useAuthStore()

const username = ref('')
const password = ref('')
const isRegister = ref(false)
const message = ref('')
const loading = ref(false)

const isSuccessMsg = computed(() => message.value.includes('成功'))

function toggleMode() {
  isRegister.value = !isRegister.value
  message.value = ''
  password.value = ''
}

async function handleSubmit() {
  if (!username.value.trim() || !password.value.trim()) {
    message.value = '用户名和密码不能为空'
    return
  }

  loading.value = true
  message.value = ''

  try {
    if (isRegister.value) {
      const result = await auth.register(username.value.trim(), password.value)
      message.value = result.message
      if (result.success) {
        isRegister.value = false
        password.value = ''
      }
    } else {
      const result = await auth.login(username.value.trim(), password.value)
      message.value = result.message
      if (result.success) {
        router.push('/')
      }
    }
  } catch (err) {
    message.value = err.response?.data?.message || '请求失败，请检查网络'
  } finally {
    loading.value = false
  }
}
</script>
