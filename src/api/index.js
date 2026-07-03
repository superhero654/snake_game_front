import axios from 'axios'

function normalizeToken(token) {
  if (!token) return ''
  return token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim()
}

const BASE_URL = import.meta.env.PROD
  ? 'https://snake-game-backend-skxu.onrender.com/api'
  : '/api'

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = normalizeToken(localStorage.getItem('token'))
  if (token) {
    config.headers = {
      ...(config.headers || {}),
      Authorization: `Bearer ${token}`,
    }
  }
  return config
})

export default api

// 后端统一返回 ApiResponse<T> = { success, message, data: T }
// 这里直接返回整个 body，由调用方根据 success 判断

export async function register(username, password) {
  const { data } = await api.post('/auth/register', { username, password })
  return data
}

export async function login(username, password) {
  const { data } = await api.post('/auth/login', { username, password })
  return data
}

export async function getLeaderboard() {
  const { data } = await api.get('/leaderboard')
  // data = { success, message, data: [...] }
  return data.data || []
}

export async function submitScore(score) {
  const { data } = await api.put('/scores', { score })
  return data
}
