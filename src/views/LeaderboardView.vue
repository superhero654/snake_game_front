<template>
  <div class="page leaderboard-bg">
    <div class="page-overlay">
      <h1 class="page-title">排行榜</h1>
      <div class="leaderboard-table">
        <table v-if="leaderboard.length">
          <thead>
            <tr>
              <th>排名</th>
              <th>用户名</th>
              <th>最高分</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(entry, index) in leaderboard" :key="entry.username">
              <td>{{ index + 1 }}</td>
              <td>{{ entry.username }}</td>
              <td>{{ entry.highScore }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="empty-text">暂无记录</p>
      </div>
      <div class="menu-buttons" style="margin-top: 32px">
        <MenuButton label="返回主页" color="green" @click="router.push('/')" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getLeaderboard } from '../api'
import MenuButton from '../components/MenuButton.vue'

const router = useRouter()
const leaderboard = ref([])

onMounted(async () => {
  try {
    leaderboard.value = await getLeaderboard()
  } catch {
    leaderboard.value = []
  }
})
</script>
