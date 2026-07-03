/**
 * Snake Game — AI Decision Module
 *
 * Three tiers of AI opponent:
 *   simpleAI  — greedy Manhattan-distance chaser, no foresight
 *   mediumAI  — A* pathfinding with survival fallback
 *   hardAI    — flood-fill safety, dynamic target switching,
 *               player interception, and wall-hugging path bias
 *
 * All functions share the same signature:
 *   (snake: Snake, foodPos: [px,py], playerBody: [[px,py],…]) => [dx,dy] | null
 *
 * Return value is a pixel-unit direction vector (e.g. [0, -40] for UP),
 * or null to keep the current heading.
 */

import { CELL_SIZE, GRID_WIDTH, GRID_HEIGHT } from './snake.js'

// ═══════════════════════════════════════════════════════════════════
// Grid helpers — internal coordinates are (gx, gy) in [0..GW) × [0..GH)
// ═══════════════════════════════════════════════════════════════════

const GW = GRID_WIDTH   // 32
const GH = GRID_HEIGHT  // 24

/** Four cardinal directions in grid units */
const DIRS = [
  [0, -1],  // UP
  [0, 1],   // DOWN
  [-1, 0],  // LEFT
  [1, 0],   // RIGHT
]

/** Pixel → grid coordinate */
function toGrid(px, py) {
  return [Math.floor(px / CELL_SIZE), Math.floor(py / CELL_SIZE)]
}

/** Grid coordinate → pixel direction vector */
function fromGrid(gx, gy) {
  return [gx * CELL_SIZE, gy * CELL_SIZE]
}

/** Snake's current direction as a grid-unit vector */
function getGridDir(snake) {
  const [dx, dy] = snake.direction
  if (dx === 0 && dy === 0) return [1, 0] // dead snake fallback
  return [dx / CELL_SIZE, dy / CELL_SIZE]
}

/**
 * The two perpendicular directions the snake is allowed to turn into.
 * In this game a snake cannot reverse — it can only choose left or right
 * relative to its current heading.
 */
function getTurnOptions(snake) {
  const [cdx, cdy] = getGridDir(snake)
  if (cdy === 0) return [[0, -1], [0, 1]]   // horizontal → up / down
  return [[-1, 0], [1, 0]]                   // vertical   → left / right
}

/** The grid cell directly ahead of the snake (straight-ahead option) */
function getStraightDir(snake) {
  return getGridDir(snake)
}

// ═══════════════════════════════════════════════════════════════════
// Board modelling
// ═══════════════════════════════════════════════════════════════════

/**
 * Build a Set of blocked grid cells ("gx,gy" strings).
 * When the snake is NOT growing the tail cell will slide forward,
 * so we optionally exclude it to avoid over-conservative blocking.
 */
function buildObstacles(aiBody, playerBody) {
  const blocked = new Set()
  for (const [px, py] of aiBody) {
    blocked.add(`${toGrid(px, py).join(',')}`)
  }
  if (playerBody) {
    for (const [px, py] of playerBody) {
      blocked.add(`${toGrid(px, py).join(',')}`)
    }
  }
  return blocked
}

/** True when (gx,gy) is inside the grid and not in the blocked set */
function isWalkable(gx, gy, blocked) {
  if (gx < 0 || gx >= GW || gy < 0 || gy >= GH) return false
  return !blocked.has(`${gx},${gy}`)
}

// ═══════════════════════════════════════════════════════════════════
// Distance
// ═══════════════════════════════════════════════════════════════════

function manhattan(gx1, gy1, gx2, gy2) {
  return Math.abs(gx1 - gx2) + Math.abs(gy1 - gy2)
}

// ═══════════════════════════════════════════════════════════════════
// A* Pathfinding
//
// Standard A* on the 32×24 grid.  Cost g(n) is steps from start;
// heuristic h(n) is Manhattan distance.  This is admissible on a
// 4-connected grid, so the first time we pop the goal node we have
// the shortest path.
//
// Returns an array of grid cells from start→goal (exclusive of start),
// or null when no path exists.
// ═══════════════════════════════════════════════════════════════════

function astar(startGx, startGy, goalGx, goalGy, blocked) {
  // Inline min-heap would be faster, but the grid is tiny (768 cells);
  // a sorted array per pop is ~0.1 ms in practice.
  const open = []
  const closed = new Set()
  const gScore = {}
  const parent = {}

  const startKey = `${startGx},${startGy}`
  gScore[startKey] = 0
  open.push({ x: startGx, y: startGy, f: manhattan(startGx, startGy, goalGx, goalGy) })

  while (open.length > 0) {
    // Pop lowest-f node  (sort descending so .pop() is O(1) amortized)
    open.sort((a, b) => b.f - a.f)
    const node = open.pop()
    const nodeKey = `${node.x},${node.y}`

    if (node.x === goalGx && node.y === goalGy) {
      // Reconstruct path by walking parent chain from goal to start,
      // then reversing so path[0] is the first step.
      const path = []
      let cur = nodeKey
      while (cur !== startKey) {
        const [cx, cy] = cur.split(',').map(Number)
        path.unshift([cx, cy])
        cur = parent[cur]
      }
      return path
    }

    if (closed.has(nodeKey)) continue
    closed.add(nodeKey)

    for (const [dx, dy] of DIRS) {
      const nx = node.x + dx
      const ny = node.y + dy
      const nk = `${nx},${ny}`

      if (!isWalkable(nx, ny, blocked)) continue
      if (closed.has(nk)) continue

      const tg = (gScore[nodeKey] || 0) + 1   // uniform edge cost = 1
      if (tg < (gScore[nk] ?? Infinity)) {
        gScore[nk] = tg
        parent[nk] = nodeKey
        open.push({ x: nx, y: ny, f: tg + manhattan(nx, ny, goalGx, goalGy) })
      }
    }
  }

  return null // no path exists
}

// ═══════════════════════════════════════════════════════════════════
// Flood Fill (BFS) — Reachable-space evaluator
//
// Counts every walkable cell reachable from (startGx,startGy) without
// crossing blocked cells.  This is the key safety metric for Hard AI:
// if the reachable area is smaller than the snake's body length, the
// snake cannot fit and will inevitably suffocate itself.
//
// The `maxCount` cap avoids scanning the full 768-cell grid every time;
// for safety checks we only need to know "is there at least snakeLen
// cells available?", so Hard AI passes `aiLen` as the cap.
// ═══════════════════════════════════════════════════════════════════

function floodFill(startGx, startGy, blocked, maxCount = Infinity) {
  const visited = new Set()
  const queue = [[startGx, startGy]]
  visited.add(`${startGx},${startGy}`)
  let count = 0

  while (queue.length > 0 && count < maxCount) {
    const [cx, cy] = queue.shift()
    count++

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx
      const ny = cy + dy
      const nk = `${nx},${ny}`
      if (!isWalkable(nx, ny, blocked)) continue
      if (visited.has(nk)) continue
      visited.add(nk)
      queue.push([nx, ny])
    }
  }

  return count
}

// ═══════════════════════════════════════════════════════════════════
// Obstacle-set builder for move evaluation
//
// Shared prep: assemble blocked cells, carve out the AI's own head
// (since we're moving FROM it) and the tail if not growing.
// ═══════════════════════════════════════════════════════════════════

function prepBlocked(snake, playerBody) {
  const blocked = buildObstacles(snake.body, playerBody)
  const [hpx, hpy] = snake.body[0]
  blocked.delete(`${toGrid(hpx, hpy).join(',')}`)
  if (!snake.grow && snake.body.length > 0) {
    const [tpx, tpy] = snake.body[snake.body.length - 1]
    blocked.delete(`${toGrid(tpx, tpy).join(',')}`)
  }
  return blocked
}

// ═══════════════════════════════════════════════════════════════════
// ═══════════════  SIMPLE AI  ═══════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════

/**
 * Simple AI — greedy food chaser with zero foresight.
 *
 * Strategy:
 *   1. Enumerate the two perpendicular turn directions.
 *   2. Discard any that immediately hit a wall or body.
 *   3. Pick whichever lands the head closest to the food (Manhattan).
 *
 * This AI appears "dumb" because it optimises one step ahead without
 * considering that a cell may be a dead end or that the player is
 * nearby.  It will happily steer into a corridor that has no exit or
 * turn towards the player's body.
 */
export function simpleAI(snake, foodPos, playerBody) {
  const [hpx, hpy] = snake.body[0]
  const [hgx, hgy] = toGrid(hpx, hpy)
  const [fgx, fgy] = toGrid(foodPos[0], foodPos[1])

  const blocked = prepBlocked(snake, playerBody)
  const options = getTurnOptions(snake)

  const safe = options.filter(([dx, dy]) =>
    isWalkable(hgx + dx, hgy + dy, blocked),
  )
  if (safe.length === 0) return null

  // Greedy Manhattan sort — closer to food wins
  safe.sort((a, b) => {
    const da = manhattan(hgx + a[0], hgy + a[1], fgx, fgy)
    const db = manhattan(hgx + b[0], hgy + b[1], fgx, fgy)
    return da - db
  })

  return fromGrid(safe[0][0], safe[0][1])
}

// ═══════════════════════════════════════════════════════════════════
// ═══════════════  MEDIUM AI  ═══════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════

/**
 * Medium AI — A* pathfinding with survival-mode fallback.
 *
 * Strategy:
 *   1. Run A* from each legal turn option to the food.
 *   2. If any path exists, take the turn with the shortest path,
 *      provided it beats simply going straight.
 *   3. If NO path to food exists (e.g. player's body is blocking):
 *      enter Survival Mode — among safe turns, pick the one whose
 *      flood-fill reachable area is largest, maximising time alive.
 */
export function mediumAI(snake, foodPos, playerBody) {
  const [hpx, hpy] = snake.body[0]
  const [hgx, hgy] = toGrid(hpx, hpy)
  const [fgx, fgy] = toGrid(foodPos[0], foodPos[1])

  const blocked = prepBlocked(snake, playerBody)
  const options = getTurnOptions(snake)

  // Baseline: going straight
  const [sdx, sdy] = getStraightDir(snake)
  const sgx = hgx + sdx
  const sgy = hgy + sdy
  const straightSafe = isWalkable(sgx, sgy, blocked)
  const straightPath = straightSafe ? astar(sgx, sgy, fgx, fgy, blocked) : null
  const straightLen = straightPath ? straightPath.length : Infinity

  // Evaluate each turn
  const evaluated = options.map(([dx, dy]) => {
    const nx = hgx + dx
    const ny = hgy + dy
    if (!isWalkable(nx, ny, blocked)) {
      return { dir: [dx, dy], pathLen: Infinity, reachable: 0 }
    }
    const path = astar(nx, ny, fgx, fgy, blocked)
    const reachable = floodFill(nx, ny, blocked)
    return {
      dir: [dx, dy],
      pathLen: path ? path.length : Infinity,
      reachable,
    }
  })

  // Phase 1 — pick a turn with a path to food
  const withPath = evaluated.filter(e => e.pathLen < Infinity)
  if (withPath.length > 0) {
    withPath.sort((a, b) => a.pathLen - b.pathLen)
    const best = withPath[0]
    // Only turn if it beats going straight  (or straight is unsafe)
    if (!straightSafe || best.pathLen < straightLen) {
      return fromGrid(best.dir[0], best.dir[1])
    }
    // Otherwise keep going straight — no turn needed
    return null
  }

  // Phase 2 — survival mode: no path to food; maximise open space
  if (!straightSafe) {
    const safe = evaluated.filter(e => e.reachable > 0)
    if (safe.length > 0) {
      safe.sort((a, b) => b.reachable - a.reachable)
      return fromGrid(safe[0].dir[0], safe[0].dir[1])
    }
  }

  return null // doom — every option is blocked
}

// ═══════════════════════════════════════════════════════════════════
// ═══════════════════  HARD AI  ═════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════

/**
 * Hard AI — flood-fill safety checker, dynamic target selection,
 * player-trajectory interception, and wall/body-hugging path bias.
 *
 * Algorithm (per evaluation tick):
 *
 *   ┌─ 1. FLOOD-FILL SAFETY GATE ─────────────────────────────────┐
 *   │  For each candidate move, simulate the board state after     │
 *   │  taking it: add the new head, remove the tail if not         │
 *   │  growing.  Run Flood Fill from the new head.  If the         │
 *   │  reachable cell count is less than the AI's body length      │
 *   │  (and less than ~30 % of the board), flag it as a DEAD END   │
 *   │  and heavily penalise.  This prevents the classic "chase     │
 *   │  food into a box canyon" suicide.                            │
 *   └─────────────────────────────────────────────────────────────┘
 *
 *   ┌─ 2. DYNAMIC TARGET SELECTION ───────────────────────────────┐
 *   │  Compute Manhattan distances from both snakes to the food.   │
 *   │                                                              │
 *   │  • If AI is closer → target = food (perfect A* chase).       │
 *   │  • If PLAYER is closer, OR AI is ≥ 4 segments longer →       │
 *   │    target = player's predicted position 2 steps ahead.       │
 *   │    This makes the AI intercept the player's path and block   │
 *   │    their access to the food, or box them in.                 │
 *   └─────────────────────────────────────────────────────────────┘
 *
 *   ┌─ 3. TIGHT-MOVEMENT PATH BIAS ───────────────────────────────┐
 *   │  After computing the A* score, add a small per-cell bonus    │
 *   │  for each adjacent wall or snake-body cell.  This encourages │
 *   │  the AI to "hug" existing obstacles rather than wandering    │
 *   │  into open space, compacting its footprint and leaving more  │
 *   │  room to manoeuvre later.                                    │
 *   └─────────────────────────────────────────────────────────────┘
 *
 *   ┌─ 4. STRAIGHT-LINE BASELINE ─────────────────────────────────┐
 *   │  Evaluate the "keep going straight" option with the same     │
 *   │  scoring formula.  Only issue a turn command when the best   │
 *   │  turn's score exceeds the straight-line score.  This avoids  │
 *   │  unnecessary wiggling.                                       │
 *   └─────────────────────────────────────────────────────────────┘
 */
export function hardAI(snake, foodPos, playerBody) {
  const [hpx, hpy] = snake.body[0]
  const [hgx, hgy] = toGrid(hpx, hpy)
  const [fgx, fgy] = toGrid(foodPos[0], foodPos[1])

  const blocked = prepBlocked(snake, playerBody)
  const aiLen = snake.body.length

  // ── Step 2: pick target ──────────────────────────────────────────
  let targetGx = fgx
  let targetGy = fgy

  if (playerBody && playerBody.length > 0) {
    const [phgx, phgy] = toGrid(playerBody[0][0], playerBody[0][1])
    const aiDist = manhattan(hgx, hgy, fgx, fgy)
    const plDist = manhattan(phgx, phgy, fgx, fgy)

    // Switch to interception when we'd lose the race or have bulk advantage
    if (plDist < aiDist || aiLen > playerBody.length + 3) {
      // Infer the player's current heading from their first two segments
      let pdx = 0, pdy = 0
      if (playerBody.length >= 2) {
        const [phx, phy] = playerBody[0]
        const [pnx, pny] = playerBody[1]
        pdx = phx > pnx ? 1 : phx < pnx ? -1 : 0
        pdy = phy > pny ? 1 : phy < pny ? -1 : 0
      }
      // Target 2 cells ahead of the player's head (leading interception)
      targetGx = phgx + pdx * 2
      targetGy = phgy + pdy * 2
      // Clamp inside the board
      targetGx = Math.max(0, Math.min(GW - 1, targetGx))
      targetGy = Math.max(0, Math.min(GH - 1, targetGy))
    }
  }

  // ── Helper: score a candidate (gx, gy) after simulating the move ──
  const evaluate = (gx, gy) => {
    // --- build simulated blocked set for this candidate ---
    const simBlocked = new Set(blocked)
    simBlocked.add(`${gx},${gy}`)
    if (!snake.grow && snake.body.length > 0) {
      const [tpx, tpy] = snake.body[snake.body.length - 1]
      simBlocked.delete(`${toGrid(tpx, tpy).join(',')}`)
    }

    // --- Step 1: flood-fill safety gate ---
    // Cap the fill at aiLen: we only care whether there are at least
    // aiLen reachable cells.  Scanning the whole board every tick is
    // unnecessary; this early-exit keeps the check O(aiLen) in the
    // common case instead of O(GW·GH).
    const reachable = floodFill(gx, gy, simBlocked, aiLen)
    const isDeadEnd = reachable < aiLen && reachable < GW * GH * 0.3
    // NOTE: the 0.3 threshold means we still accept a slightly tight
    // corridor if the snake is short — a 3-cell snake in a 20-cell
    // room is fine.  The && ensures we only flag when BOTH conditions
    // hold: not enough space AND the room is a small fraction of the
    // total board (so there's no larger area to escape into).

    if (isDeadEnd) {
      return { score: -1000 + reachable * 0.5, deadEnd: true, reachable, pathLen: Infinity }
    }

    // --- A* to target ---
    const path = astar(gx, gy, targetGx, targetGy, simBlocked)
    const pathLen = path ? path.length : Infinity

    // --- Base score ---
    let score = 0
    if (path) {
      // Inverse path length — shorter is better.  Multiply by 5 so
      // that one step of path length ≈ 5 "tightness points".
      score = 1000 - pathLen * 5
    } else {
      // Unreachable target: fall back to maximising living space.
      score = reachable * 2
    }

    // --- Step 3: tight-movement bonus ---
    // Reward cells that are adjacent to walls or existing snake
    // bodies.  This creates a "surface tension" that keeps the AI
    // compact, leaving more open area for future manoeuvres.
    let tightness = 0
    for (const [wdx, wdy] of DIRS) {
      const ax = gx + wdx
      const ay = gy + wdy
      if (ax < 0 || ax >= GW || ay < 0 || ay >= GH) {
        tightness += 2  // wall contact  (stronger pull — walls are permanent)
      } else if (simBlocked.has(`${ax},${ay}`)) {
        tightness += 1  // body contact  (weaker — body may move)
      }
    }
    score += tightness * 2

    return { score, deadEnd: false, reachable, pathLen }
  }

  // ── Evaluate turn options ────────────────────────────────────────
  const options = getTurnOptions(snake)
  const evaluated = options.map(([dx, dy]) => {
    const nx = hgx + dx
    const ny = hgy + dy
    if (!isWalkable(nx, ny, blocked)) {
      return { dir: [dx, dy], score: -Infinity, deadEnd: true }
    }
    return { dir: [dx, dy], ...evaluate(nx, ny) }
  })

  // ── Evaluate straight-line baseline ──────────────────────────────
  const [sdx, sdy] = getStraightDir(snake)
  const sgx = hgx + sdx
  const sgy = hgy + sdy
  let straightScore = -Infinity
  if (isWalkable(sgx, sgy, blocked)) {
    straightScore = evaluate(sgx, sgy).score
  }

  // ── Choose best action ───────────────────────────────────────────
  const viable = evaluated.filter(e => e.score > -Infinity)
  if (viable.length === 0) return null // trapped — nothing to do

  // Prefer non-dead-end moves, but fall back to dead ends if that's
  // all we have (something is better than nothing).
  const nonDead = viable.filter(e => !e.deadEnd)
  const candidates = nonDead.length > 0 ? nonDead : viable

  candidates.sort((a, b) => b.score - a.score)
  const best = candidates[0]

  // Step 4: only turn when it beats continuing straight.
  // A small hysteresis margin (5) prevents oscillating between
  // straight and turn on ties.
  if (straightScore > -Infinity && straightScore >= best.score - 5) {
    return null // keep current heading
  }

  return fromGrid(best.dir[0], best.dir[1])
}
