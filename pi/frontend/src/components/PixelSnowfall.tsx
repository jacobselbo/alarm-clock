import { useEffect, useMemo, useRef } from 'react'
import snowman1PixelArt from '../assets/pixelart_exports/snowman1.png'
import snowman2PixelArt from '../assets/pixelart_exports/snowman2.png'
import treePixelArt from '../assets/pixelart_exports/tree.png'
import tree2PixelArt from '../assets/pixelart_exports/tree2.png'

/**
 * Tune all falling-snow parameters here (values are in low-res pixel-grid units
 * unless noted; multiply by `pixelScale` for approximate screen pixels).
 */
export const SNOWFALL_CONFIG = {
  pixelScale: 4, // Screen pixels per canvas pixel (higher = chunkier retro pixels, lower CPU)
  fps: 24, // Target animation frame rate
  flakeCount: 150, // Total snowflakes on screen
  baseSpeed: 0.25, // Base downward speed
  speedPerSize: 0.14, // Extra speed per flake size tier
  speedJitter: 0.2, // Random speed variation
  driftRange: 0.18, // Max horizontal wind drift
  swayAmplitude: 0.12, // Sinusoidal side-to-side sway
  smallFlakeChance: 0.65, // Probability of 1x1 flake
  mediumFlakeChance: 0.27, // Probability of 2x2 flake (remainder = 3x3 '+' flake)
  flakeColor: '254, 243, 226', // RGB color for snowflakes
} as const

/**
 * Tune all dynamic snowbank parameters here.
 */
export const SNOWBANK_CONFIG = {
  endRatio: 1, // Horizontal fraction of screen width covered (1 = full width)
  taperColumns: 0, // Columns at the right edge that taper down (0 = no taper)
  minHeight: 5, // Minimum max-bank height (in pixel-grid units)
  maxHeightCap: 14, // Hard cap for bank height (in pixel-grid units)
  heightRatio: 0.08, // Max bank height as a fraction of screen height
  floorHeight: 1.5, // Lowest allowed point on the bank
  baseLevelMin: 2, // Minimum baseline height for random wave
  baseLevelRatio: 0.35, // Random baseline height multiplier of maxBank
  amp1Min: 0.8, // Primary wave minimum amplitude
  amp1Ratio: 0.2, // Primary wave multiplier of maxBank
  amp2Min: 0.4, // Secondary wave minimum amplitude
  amp2Ratio: 0.1, // Secondary wave multiplier of maxBank
  detailAmp: 0.4, // High-frequency ripple amplitude
  refreshMs: 30_000, // How often (ms) a new random snowbank target is chosen
  morphSpeed: 0.002, // Per-frame easing toward target (lower = slower morph)
  topBandPx: 1, // Thickness of top highlight band (in pixel-grid units)
  colors: {
    top: '#ffffff',
    middle: '#f2f2f2',
    bottom: '#e2e2e2',
  },
} as const

/**
 * Tune random trees & snowmen placed along the bottom snowbank
 * between the clock+date (left) and alarm button (right).
 */
export const SNOWBANK_SPRITES_CONFIG = {
  count: 6, // Number of sprites placed along the bottom gap
  minLeftPct: 50, // Left boundary (% of screen width, to the right of clock+date)
  maxLeftPct: 83, // Right boundary (% of screen width, to the left of alarm button)
  treeMinHeightPx: 84, // Minimum tree height in screen px
  treeMaxHeightPx: 116, // Maximum tree height in screen px
  snowmanMinHeightPx: 48, // Minimum snowman height in screen px
  snowmanMaxHeightPx: 66, // Maximum snowman height in screen px
  snowTuckPx: 8, // How many px the sprite base tucks into the snowbank crest
} as const

// Weighted toward trees so trees appear more frequently than snowmen
const SPRITE_POOL = [
  { src: treePixelArt, kind: 'tree' },
  { src: treePixelArt, kind: 'tree' },
  { src: tree2PixelArt, kind: 'tree' },
  { src: tree2PixelArt, kind: 'tree' },
  { src: snowman1PixelArt, kind: 'snowman' },
  { src: snowman2PixelArt, kind: 'snowman' },
] as const

interface PlacedSprite {
  src: string
  leftPct: number
  left: string
  height: string
}

function generateRandomSprites(): PlacedSprite[] {
  const {
    count,
    minLeftPct,
    maxLeftPct,
    treeMinHeightPx,
    treeMaxHeightPx,
    snowmanMinHeightPx,
    snowmanMaxHeightPx,
  } = SNOWBANK_SPRITES_CONFIG
  if (count <= 0) return []

  const span = maxLeftPct - minLeftPct
  const slotWidth = span / count

  return Array.from({ length: count }, (_, idx) => {
    const slotStart = minLeftPct + idx * slotWidth
    const jitter = slotWidth * (0.1 + Math.random() * 0.6)
    const leftPct = Math.min(maxLeftPct, Math.max(minLeftPct, slotStart + jitter))
    const picked = SPRITE_POOL[Math.floor(Math.random() * SPRITE_POOL.length)]
    const minH = picked.kind === 'tree' ? treeMinHeightPx : snowmanMinHeightPx
    const maxH = picked.kind === 'tree' ? treeMaxHeightPx : snowmanMaxHeightPx
    const heightPx = Math.round(minH + Math.random() * (maxH - minH))
    return {
      src: picked.src,
      leftPct,
      left: `${leftPct.toFixed(1)}%`,
      height: `${heightPx}px`,
    }
  })
}

interface PixelSnowfallProps {
  active?: boolean
  showSnowfall?: boolean
  showGround?: boolean
}

interface Flake {
  x: number
  y: number
  speed: number
  drift: number
  size: 1 | 2 | 3
  alpha: number
  phase: number
}

function createFlake(width: number, height: number, randomY: boolean): Flake {
  const roll = Math.random()
  const size: 1 | 2 | 3 =
    roll < SNOWFALL_CONFIG.smallFlakeChance
      ? 1
      : roll < SNOWFALL_CONFIG.smallFlakeChance + SNOWFALL_CONFIG.mediumFlakeChance
        ? 2
        : 3
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -4,
    speed:
      SNOWFALL_CONFIG.baseSpeed +
      size * SNOWFALL_CONFIG.speedPerSize +
      Math.random() * SNOWFALL_CONFIG.speedJitter,
    drift: (Math.random() - 0.5) * SNOWFALL_CONFIG.driftRange,
    size,
    alpha: size === 1 ? 0.55 + Math.random() * 0.3 : 0.75 + Math.random() * 0.25,
    phase: Math.random() * Math.PI * 2,
  }
}

function createRandomSnowbank(width: number, maxBank: number): Float32Array {
  const bankWidth = Math.max(1, Math.floor(width * SNOWBANK_CONFIG.endRatio))
  const heights = new Float32Array(bankWidth)
  const p1 = Math.random() * Math.PI * 2
  const p2 = Math.random() * Math.PI * 2
  const p3 = Math.random() * Math.PI * 2
  const baseLevel =
    SNOWBANK_CONFIG.baseLevelMin +
    Math.random() * Math.max(1.5, maxBank * SNOWBANK_CONFIG.baseLevelRatio)
  const amp1 =
    SNOWBANK_CONFIG.amp1Min + Math.random() * Math.max(0.8, maxBank * SNOWBANK_CONFIG.amp1Ratio)
  const amp2 =
    SNOWBANK_CONFIG.amp2Min + Math.random() * Math.max(0.5, maxBank * SNOWBANK_CONFIG.amp2Ratio)

  for (let x = 0; x < bankWidth; x++) {
    const raw =
      baseLevel +
      Math.sin(x * 0.06 + p1) * amp1 +
      Math.cos(x * 0.14 + p2) * amp2 +
      Math.sin(x * 0.27 + p3) * SNOWBANK_CONFIG.detailAmp
    const clamped = Math.max(SNOWBANK_CONFIG.floorHeight, Math.min(maxBank, raw))
    const distFromEnd = bankWidth - 1 - x
    const edgeFactor =
      SNOWBANK_CONFIG.taperColumns > 0 && distFromEnd < SNOWBANK_CONFIG.taperColumns
        ? distFromEnd / SNOWBANK_CONFIG.taperColumns
        : 1
    heights[x] = clamped * edgeFactor
  }
  return heights
}

export function PixelSnowfall({
  active = true,
  showSnowfall = true,
  showGround = true,
}: PixelSnowfallProps) {
  const bankCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const snowCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const spriteRefs = useRef<(HTMLImageElement | null)[]>([])
  const showSnowfallRef = useRef(showSnowfall)
  showSnowfallRef.current = showSnowfall
  const showGroundRef = useRef(showGround)
  showGroundRef.current = showGround
  const sprites = useMemo(() => (active ? generateRandomSprites() : []), [active])

  useEffect(() => {
    const bankCanvas = bankCanvasRef.current
    const snowCanvas = snowCanvasRef.current
    if (!bankCanvas || !snowCanvas || !active) return

    const bankCtx = bankCanvas.getContext('2d')
    const snowCtx = snowCanvas.getContext('2d')
    if (!bankCtx || !snowCtx) return

    const getMaxBankHeight = (h: number) =>
      Math.max(
        SNOWBANK_CONFIG.minHeight,
        Math.min(SNOWBANK_CONFIG.maxHeightCap, Math.floor(h * SNOWBANK_CONFIG.heightRatio))
      )

    let width = Math.max(1, Math.ceil(window.innerWidth / SNOWFALL_CONFIG.pixelScale))
    let height = Math.max(1, Math.ceil(window.innerHeight / SNOWFALL_CONFIG.pixelScale))
    bankCanvas.width = width
    bankCanvas.height = height
    snowCanvas.width = width
    snowCanvas.height = height

    let snowHeights = createRandomSnowbank(width, getMaxBankHeight(height))
    let targetHeights = createRandomSnowbank(width, getMaxBankHeight(height))

    const flakes: Flake[] = Array.from({ length: SNOWFALL_CONFIG.flakeCount }, () =>
      createFlake(width, height, true)
    )

    const handleResize = () => {
      width = Math.max(1, Math.ceil(window.innerWidth / SNOWFALL_CONFIG.pixelScale))
      height = Math.max(1, Math.ceil(window.innerHeight / SNOWFALL_CONFIG.pixelScale))
      bankCanvas.width = width
      bankCanvas.height = height
      snowCanvas.width = width
      snowCanvas.height = height
      const maxBank = getMaxBankHeight(height)
      snowHeights = createRandomSnowbank(width, maxBank)
      targetHeights = createRandomSnowbank(width, maxBank)
    }
    window.addEventListener('resize', handleResize)

    const frameIntervalMs = 1000 / SNOWFALL_CONFIG.fps
    let rafId = 0
    let lastFrame = 0
    let lastTargetRefresh = 0

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render)
      if (now - lastFrame < frameIntervalMs) return
      lastFrame = now

      if (now - lastTargetRefresh >= SNOWBANK_CONFIG.refreshMs) {
        lastTargetRefresh = now
        targetHeights = createRandomSnowbank(width, getMaxBankHeight(height))
      }

      snowCtx.clearRect(0, 0, width, height)
      bankCtx.clearRect(0, 0, width, height)
      const t = now * 0.001

      if (showSnowfallRef.current) {
        for (let i = 0; i < flakes.length; i++) {
          const flake = flakes[i]
          flake.y += flake.speed
          flake.x += flake.drift + Math.sin(t + flake.phase) * SNOWFALL_CONFIG.swayAmplitude

          if (flake.y > height + 3) {
            flakes[i] = createFlake(width, height, false)
            continue
          }
          if (flake.x < -3) flake.x = width + 2
          if (flake.x > width + 3) flake.x = -2

          const px = Math.round(flake.x)
          const py = Math.round(flake.y)

          snowCtx.fillStyle = `rgba(${SNOWFALL_CONFIG.flakeColor}, ${flake.alpha.toFixed(2)})`
          if (flake.size === 1) {
            snowCtx.fillRect(px, py, 1, 1)
          } else if (flake.size === 2) {
            snowCtx.fillRect(px, py, 2, 2)
          } else {
            snowCtx.fillRect(px, py - 1, 1, 3)
            snowCtx.fillRect(px - 1, py, 3, 1)
          }
        }
      }

      // Smoothly morph the pixel snowbank toward its current random target
      for (let x = 0; x < snowHeights.length; x++) {
        snowHeights[x] += (targetHeights[x] - snowHeights[x]) * SNOWBANK_CONFIG.morphSpeed
        if (!showGroundRef.current) continue
        const h = Math.floor(snowHeights[x])
        if (h <= 0) continue
        const topY = height - h
        const topBand = Math.min(h, SNOWBANK_CONFIG.topBandPx)
        const remaining = h - topBand
        const midBand = Math.floor(remaining / 2)
        const botBand = remaining - midBand

        bankCtx.fillStyle = SNOWBANK_CONFIG.colors.top
        bankCtx.fillRect(x, topY, 1, topBand)
        if (midBand > 0) {
          bankCtx.fillStyle = SNOWBANK_CONFIG.colors.middle
          bankCtx.fillRect(x, topY + topBand, 1, midBand)
        }
        if (botBand > 0) {
          bankCtx.fillStyle = SNOWBANK_CONFIG.colors.bottom
          bankCtx.fillRect(x, topY + topBand + midBand, 1, botBand)
        }
      }

      if (showGroundRef.current) {
        // Rise and fall each tree/snowman with the snowbank column directly beneath it
        for (let i = 0; i < sprites.length; i++) {
          const img = spriteRefs.current[i]
          if (!img) continue
          const col = Math.max(
            0,
            Math.min(snowHeights.length - 1, Math.round((sprites[i].leftPct / 100) * width))
          )
          const bankPx = Math.floor(snowHeights[col]) * SNOWFALL_CONFIG.pixelScale
          img.style.bottom = `${Math.max(0, bankPx - SNOWBANK_SPRITES_CONFIG.snowTuckPx)}px`
        }
      }
    }

    rafId = window.requestAnimationFrame(render)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
    }
  }, [active, sprites])

  if (!active) return null

  return (
    <>
      {showGround &&
        sprites.map((sprite, idx) => (
          <img
            key={idx}
            ref={(el) => {
              spriteRefs.current[idx] = el
            }}
            src={sprite.src}
            alt=""
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: sprite.left,
              bottom: '8px',
              height: sprite.height,
              width: 'auto',
              pointerEvents: 'none',
              zIndex: 2,
              imageRendering: 'pixelated',
            }}
          />
        ))}
      <canvas
        ref={bankCanvasRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 3,
          imageRendering: 'pixelated',
        }}
      />
      <canvas
        ref={snowCanvasRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 4,
          imageRendering: 'pixelated',
        }}
      />
    </>
  )
}
