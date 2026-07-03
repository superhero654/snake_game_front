import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import * as api from '../api'

function normalizeToken(token) {
  if (!token) return ''
  return token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim()
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('token') || '')
  const user = ref(JSON.parse(localStorage.getItem('user') || 'null'))

  const isLoggedIn = computed(() => !!token.value)

  function setSession(newToken, newUser) {
    const normalizedToken = normalizeToken(newToken)
    token.value = normalizedToken
    user.value = newUser
    localStorage.setItem('token', normalizedToken)
    localStorage.setItem('user', JSON.stringify(newUser))
  }

  async function login(username, password) {
    const res = await api.login(username, password)
    // 后端返回 ApiResponse<AuthResponse>:
    // { success, message, data: { token, message, user } }
    const inner = res.data
    if (res.success && inner?.token) {
      setSession(inner.token, inner.user)
      return { success: true, message: inner.message || res.message }
    }
    return { success: false, message: inner?.message || res.message || '登录失败' }
  }

  async function register(username, password) {
    const res = await api.register(username, password)
    // 后端注册成功也返回 token
    const inner = res.data
    if (res.success && inner?.token) {
      setSession(inner.token, inner.user)
      return { success: true, message: inner.message || res.message }
    }
    return { success: res.success, message: res.message }
  }

  function logout() {
    token.value = ''
    user.value = null
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  function updateLocalHighScore(score) {
    if (user.value && score > user.value.highScore) {
      user.value = { ...user.value, highScore: score }
      localStorage.setItem('user', JSON.stringify(user.value))
    }
  }

  return { token, user, isLoggedIn, login, register, logout, updateLocalHighScore }
})
