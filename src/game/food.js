import { CELL_SIZE, GRID_WIDTH, GRID_HEIGHT } from './snake.js'

// apple=1分, banana=3分, mango=5分
export const FOOD_TYPES = {
  Normal: { score: 1, speedMultiplier: 1.0, color: '#e53935', imageKey: 'apple' },
  SpeedUp: { score: 3, speedMultiplier: 0.7, color: '#fdd835', imageKey: 'banana' },
  MoreSpeedUp: { score: 5, speedMultiplier: 0.5, color: '#ff9800', imageKey: 'mango' },
}

function randomFoodType() {
  const roll = Math.floor(Math.random() * 10)
  if (roll <= 3) return 'Normal'
  if (roll <= 7) return 'SpeedUp'
  return 'MoreSpeedUp'
}

function randomGridPosition() {
  const col = Math.floor(Math.random() * GRID_WIDTH)
  const row = Math.floor(Math.random() * GRID_HEIGHT)
  return [col * CELL_SIZE, row * CELL_SIZE]
}

export class Food {
  constructor(type = randomFoodType()) {
    this.foodType = type
    this.position = randomGridPosition()
    this.spawnTime = performance.now() / 1000
  }

  respawn(occupiedPositions = []) {
    let attempts = 0
    do {
      this.foodType = randomFoodType()
      this.position = randomGridPosition()
      this.spawnTime = performance.now() / 1000
      attempts++
    } while (
      occupiedPositions.some(
        ([x, y]) => x === this.position[0] && y === this.position[1],
      ) &&
      attempts < 200
    )
  }

  isExpired(currentTime) {
    return currentTime - this.spawnTime > 8
  }

  isVisible(currentTime) {
    const lifetime = currentTime - this.spawnTime
    if (lifetime <= 6) return true
    // Flash in last 2 seconds
    return Math.floor((lifetime - 6) * 5) % 2 === 0
  }

  draw(ctx, images, currentTime) {
    if (!this.isVisible(currentTime)) return

    const config = FOOD_TYPES[this.foodType]
    const img = images[config.imageKey]

    if (img) {
      ctx.drawImage(
        img,
        this.position[0],
        this.position[1],
        CELL_SIZE,
        CELL_SIZE,
      )
    } else {
      ctx.fillStyle = config.color
      ctx.beginPath()
      ctx.arc(
        this.position[0] + CELL_SIZE / 2,
        this.position[1] + CELL_SIZE / 2,
        CELL_SIZE / 2 - 2,
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }
  }
}

export async function loadFoodImages() {
  const images = {}
  const entries = [
    ['apple', '/images/apple.png'],
    ['banana', '/images/banana.png'],
    ['mango', '/images/mango.png'],
  ]

  await Promise.all(
    entries.map(
      ([key, src]) =>
        new Promise((resolve) => {
          const img = new Image()
          img.onload = () => {
            images[key] = img
            resolve()
          }
          img.onerror = () => resolve()
          img.src = src
        }),
    ),
  )

  return images
}

export function getOccupiedPositions(snakes) {
  return snakes.flatMap((snake) => snake.body)
}
