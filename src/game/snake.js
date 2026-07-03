export const CELL_SIZE = 40
export const GRID_WIDTH = 32
export const GRID_HEIGHT = 24
export const CANVAS_WIDTH = 1280
export const CANVAS_HEIGHT = 960

const KEY_MAP = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
}

export class Snake {
  constructor(startPos, controls, color, headImageKey) {
    this.body = [
      startPos,
      [startPos[0] - CELL_SIZE, startPos[1]],
      [startPos[0] - CELL_SIZE * 2, startPos[1]],
    ]
    this.direction = [CELL_SIZE, 0]
    this.nextDirection = [CELL_SIZE, 0]
    this.grow = false
    this.controls = controls
    this.color = color
    this.deadColor = '#646464'
    this.headImageKey = headImageKey
    this.isDead = false
  }

  update() {
    if (this.direction[0] === 0 && this.direction[1] === 0) return

    this.direction = [...this.nextDirection]
    const head = this.body[0]
    const newHead = [head[0] + this.direction[0], head[1] + this.direction[1]]
    this.body.unshift(newHead)

    if (!this.grow) {
      this.body.pop()
    } else {
      this.grow = false
    }
  }

  changeDirection(key) {
    const dir = KEY_MAP[key]
    if (!dir) return

    const controlDir = this.controls[dir]
    if (!controlDir) return

    const [dx, dy] = this.direction
    const [nx, ny] = controlDir

    if (nx !== 0 && dx === 0) this.nextDirection = controlDir
    if (ny !== 0 && dy === 0) this.nextDirection = controlDir
  }

  checkCollision(position) {
    return this.body.some(([x, y]) => x === position[0] && y === position[1])
  }

  checkSelfCollision() {
    const [hx, hy] = this.body[0]
    return this.body.slice(1).some(([x, y]) => x === hx && y === hy)
  }

  checkCollisionWithOther(otherBody) {
    const [hx, hy] = this.body[0]
    return otherBody.some(([x, y]) => x === hx && y === hy)
  }

  stop() {
    this.direction = [0, 0]
    this.nextDirection = [0, 0]
    this.isDead = true
  }

  draw(ctx, images) {
    const head = this.body[0]
    const img = images[this.headImageKey]
    const isStopped = this.direction[0] === 0 && this.direction[1] === 0

    if (img) {
      const rotation = this.getRotation()
      ctx.save()
      ctx.translate(head[0] + CELL_SIZE / 2, head[1] + CELL_SIZE / 2)
      ctx.rotate(rotation)
      ctx.drawImage(img, -CELL_SIZE / 2, -CELL_SIZE / 2, CELL_SIZE, CELL_SIZE)
      ctx.restore()
    } else {
      ctx.fillStyle = isStopped ? this.deadColor : this.color
      ctx.fillRect(head[0], head[1], CELL_SIZE, CELL_SIZE)
    }

    ctx.fillStyle = isStopped ? this.deadColor : this.color
    for (let i = 1; i < this.body.length; i++) {
      const [x, y] = this.body[i]
      ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE)
    }
  }

  getRotation() {
    const [dx, dy] = this.direction
    if (dy < 0) return 0
    if (dx > 0) return Math.PI / 2
    if (dy > 0) return Math.PI
    if (dx < 0) return -Math.PI / 2
    return 0
  }
}

export function createPlayer1(ctx, images) {
  return new Snake(
    [200, 200],
    {
      up: [0, -CELL_SIZE],
      down: [0, CELL_SIZE],
      left: [-CELL_SIZE, 0],
      right: [CELL_SIZE, 0],
    },
    '#fc5859',
    'snakeRed',
  )
}

export function createPlayer2() {
  return new Snake(
    [800, 200],
    {
      up: [0, -CELL_SIZE],
      down: [0, CELL_SIZE],
      left: [-CELL_SIZE, 0],
      right: [CELL_SIZE, 0],
    },
    '#06a6fe',
    'snakeBlue',
  )
}

export async function loadSnakeImages() {
  const images = {}
  const entries = [
    ['snakeRed', '/images/snake_red.png'],
    ['snakeBlue', '/images/snake_blue.png'],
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
