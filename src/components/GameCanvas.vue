<template>
  <div class="game-container">
    <!-- HUD -->
    <div class="game-hud">
      <div class="hud-left">
        <span class="hud-p1">🐍 玩家: {{ state.score1 }} 分</span>
        <span v-if="state.hasTimer" class="hud-timer" :class="{ urgent: state.timeRemaining <= 10 }">
          ⏱ {{ formatTime(state.timeRemaining) }}
        </span>
      </div>
      <div class="hud-right">
        <span v-if="mode === 'ai'" class="hud-ai">
          🤖 电脑({{ diffLabel }}): {{ state.score2 }} 分
        </span>
        <span v-else-if="mode === 'two'" class="hud-p2">
          🐍 玩家2: {{ state.score2 }} 分
        </span>
      </div>
    </div>

    <!-- Canvas -->
    <div class="game-canvas-wrapper">
      <canvas
        ref="canvasRef"
        :width="CANVAS_WIDTH"
        :height="CANVAS_HEIGHT"
        tabindex="0"
        @keydown.prevent="onKeyDown"
        @touchstart.prevent="onTouchStart"
        @touchmove.prevent="onTouchMove"
        @touchend.prevent="onTouchEnd"
      />
      <!-- Game Over Overlay -->
      <div v-if="state.gameOver" class="game-over-overlay">
        <h2 class="game-over-title">{{ state.winner || '游戏结束' }}</h2>
        <p v-if="state.winnerDetail" class="winner-detail">{{ state.winnerDetail }}</p>
        <p class="score-text">
          <template v-if="mode === 'endless'">
            最终得分: {{ state.score1 }}
          </template>
          <template v-else>
            玩家: {{ state.score1 }} 分
            <span v-if="mode === 'ai'"> | 电脑: {{ state.score2 }} 分</span>
            <span v-else-if="mode === 'two'"> | 玩家2: {{ state.score2 }} 分</span>
          </template>
        </p>
        <div class="menu-buttons">
          <MenuButton label="返回主页" color="green" @click="emit('back-home')" />
          <MenuButton label="再来一局" color="blue" @click="restart" />
        </div>
      </div>
    </div>

    <!-- Mobile D-pad -->
    <div v-if="isMobile" class="mobile-controls">
      <div class="dpad dpad-left">
        <button class="dpad-btn up" @touchstart.prevent="dir('up', 1)">▲</button>
        <div class="dpad-row">
          <button class="dpad-btn left" @touchstart.prevent="dir('left', 1)">◀</button>
          <button class="dpad-btn right" @touchstart.prevent="dir('right', 1)">▶</button>
        </div>
        <button class="dpad-btn down" @touchstart.prevent="dir('down', 1)">▼</button>
      </div>
      <div v-if="mode === 'two'" class="dpad dpad-right">
        <button class="dpad-btn up" @touchstart.prevent="dir('up', 2)">▲</button>
        <div class="dpad-row">
          <button class="dpad-btn left" @touchstart.prevent="dir('left', 2)">◀</button>
          <button class="dpad-btn right" @touchstart.prevent="dir('right', 2)">▶</button>
        </div>
        <button class="dpad-btn down" @touchstart.prevent="dir('down', 2)">▼</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { GameEngine, MATCH_DURATION } from '../game/engine.js'
import { CANVAS_WIDTH, CANVAS_HEIGHT } from '../game/snake.js'
import { useAuthStore } from '../stores/auth'
import MenuButton from './MenuButton.vue'

const props = defineProps({
  mode: { type: String, default: 'endless' },
  difficulty: { type: String, default: 'medium' },
})

const emit = defineEmits(['back-home'])

const auth = useAuthStore()
const canvasRef = ref(null)
const state = ref({
  score1: 0,
  score2: 0,
  gameOver: false,
  winner: null,
  winnerDetail: '',
  timeRemaining: MATCH_DURATION,
  hasTimer: false,
})

const diffLabel = computed(() => {
  const map = { easy: '简单', medium: '中等', hard: '困难' }
  return map[props.difficulty] || '中等'
})

const isMobile = ref(false)
function checkMobile() {
  isMobile.value =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth < 768
}
checkMobile()
window.addEventListener('resize', checkMobile)

let engine = null

function formatTime(seconds) {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

onMounted(async () => {
  engine = new GameEngine(
    { mode: props.mode, difficulty: props.difficulty },
    {
      onStateChange: (newState) => {
        state.value = { ...state.value, ...newState }
      },
      onScoreSubmitted: (score) => {
        auth.updateLocalHighScore(score)
      },
    },
  )

  await engine.init()
  engine.start(canvasRef.value)
  canvasRef.value.focus()
})

onUnmounted(() => {
  engine?.stop()
})

function onKeyDown(event) {
  engine?.handleKeyDown(event.key)
}

// Touch swipe
let touchStartX = 0
let touchStartY = 0

function onTouchStart(e) {
  const t = e.touches[0]
  touchStartX = t.clientX
  touchStartY = t.clientY
}

function onTouchMove() {}

function onTouchEnd(e) {
  const t = e.changedTouches[0]
  const dx = t.clientX - touchStartX
  const dy = t.clientY - touchStartY
  const minSwipe = 30

  if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return

  if (Math.abs(dx) > Math.abs(dy)) {
    engine?.handleDirection(dx > 0 ? 'right' : 'left', 1)
  } else {
    engine?.handleDirection(dy > 0 ? 'down' : 'up', 1)
  }
}

function dir(direction, player) {
  engine?.handleDirection(direction, player)
}

function restart() {
  engine?.resetRound()
  canvasRef.value?.focus()
}
</script>
