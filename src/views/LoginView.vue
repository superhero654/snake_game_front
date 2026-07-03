<template>
  <div class="page login-bg">
    <div class="page-overlay">
      <h1 class="page-title">{{ isRegister ? '注册' : '登录' }}</h1>
      <form class="login-form" @submit.prevent="handleSubmit">
        <div class="form-group">
          <label for="username">用户名</label>
          <input
            id="username"
            v-model="username"
            type="text"
            maxlength="20"
            autocomplete="username"
            placeholder="请输入用户名"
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
            placeholder="请输入密码"
          />
        </div>
        <p class="message">{{ message }}</p>
        <div class="form-actions">
          <button type="submit" class="menu-btn green" style="width: 100%">
            {{ isRegister ? '注册' : '登录' }}
          </button>
          <button
            type="button"
            class="menu-btn blue"
            style="width: 100%"
            @click="toggleMode"
          >
            {{ isRegister ? '返回登录' : '注册新账号' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const auth = useAuthStore()

const username = ref('')
const password = ref('')
const isRegister = ref(false)
const message = ref('')
const loading = ref(false)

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
