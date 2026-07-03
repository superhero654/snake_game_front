import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  CELL_SIZE,
  createPlayer1,
  createPlayer2,
  loadSnakeImages,
} from './snake.js'
import { Food, FOOD_TYPES, getOccupiedPositions, loadFoodImages } from './food.js'
import { submitScore } from '../api'

export const BASE_INTERVAL = 0.2
export const MATCH_DURATION = 120 // 2 minutes

// ── AI difficulty config ──
const AI_CONFIG = {
  easy: {
    speedMultiplier: 1.5,    // slower
    randomness: 0.3,         // 30% random
    label: '简单',
  },
  medium: {
    speedMultiplier: 1.0,
    randomness: 0.15,        // 15% random
    label: '中等',
  },
  hard: {
    speedMultiplier: 0.7,    // faster
    randomness: 0.05,        // 5% random
    label: '困难',
  },
}

// ── AI direction picker ──
function aiDirection(snake, foodPos, randomness) {
  const [hx, hy] = snake.body[0]
  const [fx, fy] = foodPos
  const [dx, dy] = snake.direction

  const dirs = []
  if (dy === 0) { dirs.push([0, -CELL_SIZE], [0, CELL_SIZE]) }
  if (dx === 0) { dirs.push([-CELL_SIZE, 0], [CELL_SIZE, 0]) }

  // Filter unsafe moves
  const safe = dirs.filter(([ndx, ndy]) => {
    const nx = hx + ndx
    const ny = hy + ndy
    if (nx < 0 || nx >= CANVAS_WIDTH || ny < 0 || ny >= CANVAS_HEIGHT) return false
    const bodyWithoutTail = snake.body.slice(0, -1)
    return !bodyWithoutTail.some(([bx, by]) => bx === nx && by === ny)
  })

  if (safe.length === 0) return null

  // Random move?
  if (Math.random() < randomness) {
    return safe[Math.floor(Math.random() * safe.length)]
  }

  // Greedy: closest to food
  safe.sort((a, b) => {
    const da = Math.abs(hx + a[0] - fx) + Math.abs(hy + a[1] - fy)
    const db = Math.abs(hx + b[0] - fx) + Math.abs(hy + b[1] - fy)
    return da - db
  })
  return safe[0]
}

// ── Engine ──
export class GameEngine {
  /**
   * @param {Object} options
   * @param {'endless'|'ai'|'two'} options.mode
   * @param {'easy'|'medium'|'hard'} [options.difficulty]  - only for ai mode
   * @param {Object} [callbacks]
   */
  constructor(options, callbacks = {}) {
    this.mode = options.mode
    this.difficulty = options.difficulty || 'medium'
    this.callbacks = callbacks

    this.snake1 = createPlayer1()
    this.snake2 = null  // ai opponent or player2

    this.food = new Food()
    this.score1 = 0
    this.score2 = 0
    this.snake1Dead = false
    this.snake2Dead = false
    this.snake1LastUpdate = 0
    this.snake2LastUpdate = 0
    this.snake1Interval = BASE_INTERVAL
    this.snake2Interval = BASE_INTERVAL

    this.gameOver = false
    this.winner = null
    this.winnerDetail = ''

    // Timer (for ai and two modes)
    this.hasTimer = this.mode === 'ai' || this.mode === 'two'
    this.timeRemaining = MATCH_DURATION
    this.timerStart = 0

    this.images = {}
    this.bgImage = null
    this.running = false
    this.animationId = null
    this.scoreSubmitted = false

    // Audio
    this.audio = {
      playBgm: null,
      dieBgm: null,
      eatSound: null,
    }
  }

  async init() {
    const [snakeImages, foodImages, bg] = await Promise.all([
      loadSnakeImages(),
      loadFoodImages(),
      this.loadImage('/images/bg.png'),
    ])
    this.images = { ...snakeImages, ...foodImages }
    this.bgImage = bg
    this.initAudio()
  }

  loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = src
    })
  }

  initAudio() {
    this.audio.playBgm = this.createAudio('/audio/play_bgm.ogg', 0.4, true)
    this.audio.dieBgm = this.createAudio('/audio/die_bgm.ogg', 0.6, false)
    this.audio.eatSound = this.createAudio('/audio/eat_bgm.ogg', 0.7, false)
  }

  createAudio(src, volume, loop) {
    const audio = new Audio(src)
    audio.volume = volume
    audio.loop = loop
    audio.onerror = () => {}
    return audio
  }

  start(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.running = true
    this.resetRound()
    this.playBgm()
    this.loop()
  }

  stop() {
    this.running = false
    if (this.animationId) {
      cancelAnimationFrame(this.animationId)
    }
    this.stopBgm()
  }

  resetRound() {
    this.snake1 = createPlayer1()
    if (this.mode === 'ai') {
      const cfg = AI_CONFIG[this.difficulty]
      this.snake2 = createPlayer2()
      this.snake2Interval = BASE_INTERVAL * cfg.speedMultiplier
    } else if (this.mode === 'two') {
      this.snake2 = createPlayer2()
      this.snake2Interval = BASE_INTERVAL
    } else {
      this.snake2 = null
    }

    this.food = new Food()
    this.score1 = 0
    this.score2 = 0
    this.snake1Dead = false
    this.snake2Dead = false
    this.snake1LastUpdate = 0
    this.snake2LastUpdate = 0
    this.snake1Interval = BASE_INTERVAL
    this.gameOver = false
    this.winner = null
    this.winnerDetail = ''
    this.timeRemaining = MATCH_DURATION
    this.timerStart = performance.now() / 1000
    this.scoreSubmitted = false
    this.playBgm()
  }

  handleKeyDown(key) {
    if (this.gameOver) {
      if (key === 'r' || key === 'R') {
        this.resetRound()
        this.callbacks.onStateChange?.(this.getState())
      }
      return
    }

    this.snake1.changeDirection(key)
    if (this.snake2 && this.mode === 'two') {
      this.snake2.changeDirection(key)
    }
  }

  handleDirection(dir, player) {
    if (this.gameOver) return
    const keyMap = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
    const key = keyMap[dir]
    if (!key) return

    if (player === 1) {
      this.snake1.changeDirection(key)
    }
    if (player === 2 && this.snake2 && this.mode === 'two') {
      this.snake2.changeDirection(key)
    }
  }

  loop = () => {
    if (!this.running) return
    this.update()
    this.draw()
    this.animationId = requestAnimationFrame(this.loop)
  }

  update() {
    if (this.gameOver) return

    const currentTime = performance.now() / 1000

    // Timer update
    if (this.hasTimer && this.timerStart > 0) {
      const elapsed = currentTime - this.timerStart
      this.timeRemaining = Math.max(0, MATCH_DURATION - elapsed)
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0
        this.resolveByScore()
        return
      }
    }

    // Food expiry
    if (this.food.isExpired(currentTime)) {
      this.food.respawn(getOccupiedPositions(this.getSnakes()))
    }

    // AI logic
    if (this.mode === 'ai' && this.snake2 && !this.snake2Dead) {
      const cfg = AI_CONFIG[this.difficulty]
      const newDir = aiDirection(this.snake2, this.food.position, cfg.randomness)
      if (newDir) {
        this.snake2.nextDirection = newDir
      }
    }

    // Snake 1 update
    if (!this.snake1Dead && currentTime - this.snake1LastUpdate >= this.snake1Interval) {
      this.snake1LastUpdate = currentTime
      this.snake1.update()
    }

    // Snake 2 update
    if (
      this.snake2 &&
      !this.snake2Dead &&
      currentTime - this.snake2LastUpdate >= this.snake2Interval
    ) {
      this.snake2LastUpdate = currentTime
      this.snake2.update()
    }

    // Collision detection
    const snake1NowDead =
      !this.snake1Dead &&
      (this.checkBoundary(this.snake1) ||
        this.snake1.checkSelfCollision() ||
        (this.snake2 && this.snake1.checkCollisionWithOther(this.snake2.body)))

    const snake2NowDead =
      this.snake2 &&
      !this.snake2Dead &&
      (this.checkBoundary(this.snake2) ||
        this.snake2.checkSelfCollision() ||
        this.snake2.checkCollisionWithOther(this.snake1.body))

    if (snake1NowDead) {
      this.snake1Dead = true
      this.snake1.stop()
      this.playDieSound()
      this.stopBgm()
    }
    if (snake2NowDead) {
      this.snake2Dead = true
      this.snake2.stop()
      this.playDieSound()
      if (this.mode === 'two') this.stopBgm()
    }

    // Check food
    this.checkFoodCollision()

    // Resolve game end
    if (this.mode === 'endless') {
      if (this.snake1Dead) {
        this.endGame('游戏结束', `最终得分: ${this.score1}`)
      }
    } else if (this.mode === 'ai') {
      if (this.snake1Dead && this.snake2Dead) {
        this.resolveByScore()
      } else if (this.snake1Dead) {
        this.endGame('电脑获胜！', '玩家撞墙或碰到蛇身')
      } else if (this.snake2Dead) {
        this.endGame('玩家获胜！', '电脑撞墙或碰到蛇身')
      } else if (this.timeRemaining <= 0) {
        this.resolveByScore()
      }
    } else if (this.mode === 'two') {
      if (this.snake1Dead && this.snake2Dead) {
        this.resolveByScore()
      } else if (this.snake1Dead) {
        this.endGame('玩家2 获胜！', '玩家1撞墙或碰到蛇身')
      } else if (this.snake2Dead) {
        this.endGame('玩家1 获胜！', '玩家2撞墙或碰到蛇身')
      } else if (this.timeRemaining <= 0) {
        this.resolveByScore()
      }
    }

    this.callbacks.onStateChange?.(this.getState())
  }

  checkBoundary(snake) {
    const [hx, hy] = snake.body[0]
    return hx < 0 || hx >= CANVAS_WIDTH || hy < 0 || hy >= CANVAS_HEIGHT
  }

  checkFoodCollision() {
    const snakes = [
      { snake: this.snake1, scoreKey: 'score1', intervalKey: 'snake1Interval' },
    ]
    if (this.snake2) {
      snakes.push({
        snake: this.snake2,
        scoreKey: 'score2',
        intervalKey: 'snake2Interval',
      })
    }

    for (const { snake, scoreKey, intervalKey } of snakes) {
      const [hx, hy] = snake.body[0]
      if (hx === this.food.position[0] && hy === this.food.position[1]) {
        this.playEatSound()
        const config = FOOD_TYPES[this.food.foodType]
        this[scoreKey] += config.score
        // Speed boost: shorter interval = faster
        this[intervalKey] = BASE_INTERVAL * config.speedMultiplier
        snake.grow = true
        this.food.respawn(getOccupiedPositions(this.getSnakes()))
      }
    }
  }

  resolveByScore() {
    if (this.score1 > this.score2) {
      const label = this.mode === 'ai' ? '玩家获胜！' : '玩家1 获胜！'
      this.endGame(label, `比分: ${this.score1} - ${this.score2}`)
    } else if (this.score2 > this.score1) {
      const label = this.mode === 'ai' ? '电脑获胜！' : '玩家2 获胜！'
      this.endGame(label, `比分: ${this.score1} - ${this.score2}`)
    } else {
      this.endGame('平局！', `比分: ${this.score1} - ${this.score2}`)
    }
  }

  async endGame(title, detail) {
    this.gameOver = true
    this.winner = title
    this.winnerDetail = detail

    // Submit score for endless mode
    if (this.mode === 'endless' && !this.scoreSubmitted) {
      this.scoreSubmitted = true
      try {
        await submitScore(this.score1)
        this.callbacks.onScoreSubmitted?.(this.score1)
      } catch {
        // ignore
      }
    }

    this.callbacks.onStateChange?.(this.getState())
  }

  draw() {
    const ctx = this.ctx
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

    if (this.bgImage) {
      ctx.drawImage(this.bgImage, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
    } else {
      ctx.fillStyle = '#1b5e20'
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
      ctx.strokeStyle = 'rgba(255,255,255,0.05)'
      for (let x = 0; x <= CANVAS_WIDTH; x += CELL_SIZE) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CANVAS_HEIGHT); ctx.stroke()
      }
      for (let y = 0; y <= CANVAS_HEIGHT; y += CELL_SIZE) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CANVAS_WIDTH, y); ctx.stroke()
      }
    }

    const currentTime = performance.now() / 1000
    this.food.draw(ctx, this.images, currentTime)
    this.snake1.draw(ctx, this.images)
    if (this.snake2) {
      this.snake2.draw(ctx, this.images)
    }

    // Draw timer
    if (this.hasTimer) {
      this.drawTimer(ctx)
    }
  }

  drawTimer(ctx) {
    const mins = Math.floor(this.timeRemaining / 60)
    const secs = Math.floor(this.timeRemaining % 60)
    const text = `${mins}:${secs.toString().padStart(2, '0')}`
    const urgent = this.timeRemaining <= 10

    ctx.save()
    ctx.font = 'bold 32px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = urgent ? '#ff1744' : '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.7)'
    ctx.shadowBlur = 4
    ctx.fillText(text, CANVAS_WIDTH / 2, 40)
    ctx.restore()
  }

  getSnakes() {
    return this.snake2 ? [this.snake1, this.snake2] : [this.snake1]
  }

  getState() {
    return {
      mode: this.mode,
      difficulty: this.difficulty,
      score1: this.score1,
      score2: this.score2,
      gameOver: this.gameOver,
      winner: this.winner,
      winnerDetail: this.winnerDetail,
      timeRemaining: this.timeRemaining,
      hasTimer: this.hasTimer,
    }
  }

  // ── Audio ──

  playBgm() {
    this.audio.playBgm?.play().catch(() => {})
  }

  stopBgm() {
    if (this.audio.playBgm) {
      this.audio.playBgm.pause()
      this.audio.playBgm.currentTime = 0
    }
  }

  playDieSound() {
    this.audio.dieBgm?.play().catch(() => {})
  }

  playEatSound() {
    if (this.audio.eatSound) {
      this.audio.eatSound.currentTime = 0
      this.audio.eatSound.play().catch(() => {})
    }
  }
}
