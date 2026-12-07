import { useState } from 'react'
import { Check } from 'lucide-react'
import carImg from '../assets/pixelart_exports/car.png'
import cardImg from '../assets/pixelart_exports/card.png'
import coffeeImg from '../assets/pixelart_exports/coffee.png'
import heartImg from '../assets/pixelart_exports/heart.png'
import './AlarmPuzzle.css'

interface GridItemType {
  key: string
  label: string
  prompt: string
  src: string
  bg: string
}

const GRID_ITEMS: GridItemType[] = [
  {
    key: 'car',
    label: 'Car',
    prompt: 'Choose your favorite car',
    src: carImg,
    bg: 'rgba(96, 165, 250, 0.14)',
  },
  {
    key: 'card',
    label: 'Card',
    prompt: 'Choose your favorite game',
    src: cardImg,
    bg: 'rgba(167, 139, 250, 0.14)',
  },
  {
    key: 'coffee',
    label: 'Drink',
    prompt: 'Choose your favorite drink',
    src: coffeeImg,
    bg: 'rgba(251, 146, 60, 0.14)',
  },
  {
    key: 'heart',
    label: 'Heart',
    prompt: 'Choose how much I love you',
    src: heartImg,
    bg: 'rgba(244, 114, 182, 0.14)',
  },
]

interface GridPuzzleData {
  target: GridItemType
  tiles: GridItemType[]
  targetIndices: number[]
}

function createGridPuzzle(): GridPuzzleData {
  const target = GRID_ITEMS[Math.floor(Math.random() * GRID_ITEMS.length)]

  if (target.key === 'heart') {
    const targetIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8]
    const tiles = targetIndices.map(() => target)
    return { target, tiles, targetIndices }
  }

  const distractors = GRID_ITEMS.filter((item) => item.key !== target.key)

  const targetCount = Math.floor(Math.random() * 2) + 3 // 3 or 4 targets
  const indices = [0, 1, 2, 3, 4, 5, 6, 7, 8]
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
      ;[indices[i], indices[j]] = [indices[j], indices[i]]
  }
  const targetIndices = indices.slice(0, targetCount).sort((a, b) => a - b)
  const targetSet = new Set(targetIndices)

  const tiles: GridItemType[] = Array.from({ length: 9 }, (_, idx) => {
    if (targetSet.has(idx)) return target
    return distractors[Math.floor(Math.random() * distractors.length)]
  })

  return { target, tiles, targetIndices }
}

interface AlarmPuzzleProps {
  onSolved: () => void
  onCancel?: () => void
}

export function AlarmPuzzle({ onSolved, onCancel }: AlarmPuzzleProps) {
  const [puzzle, setPuzzle] = useState<GridPuzzleData>(() => createGridPuzzle())
  const [selectedTiles, setSelectedTiles] = useState<number[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const toggleTile = (idx: number) => {
    setErrorMsg(null)
    setSelectedTiles((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    )
  }

  const handleGridVerify = () => {
    const sortedSelected = [...selectedTiles].sort((a, b) => a - b)
    const isMatch =
      sortedSelected.length === puzzle.targetIndices.length &&
      sortedSelected.every((val, i) => val === puzzle.targetIndices[i])

    if (!isMatch) {
      setErrorMsg('Not quite — try this new grid!')
      setSelectedTiles([])
      setPuzzle(createGridPuzzle())
      return
    }
    onSolved()
  }

  return (
    <div className="alarm-puzzle-container">
      <div className="grid-prompt-header">
        <strong>{puzzle.target.prompt}</strong>
        <span>Select all matching squares</span>
      </div>
      {errorMsg && <div className="puzzle-error">{errorMsg}</div>}

      <div className="captcha-grid">
        {puzzle.tiles.map((tile, idx) => {
          const isSelected = selectedTiles.includes(idx)
          return (
            <button
              key={`${tile.key}-${idx}`}
              type="button"
              className={`captcha-tile ${isSelected ? 'selected' : ''}`}
              style={{ backgroundColor: tile.bg }}
              aria-pressed={isSelected}
              aria-label={`${tile.label} tile ${idx + 1}`}
              onClick={() => toggleTile(idx)}
            >
              <img
                src={tile.src}
                alt={tile.label}
                className="captcha-tile-img"
                width={64}
                height={64}
              />
              {isSelected && (
                <span className="captcha-check">
                  <Check size={16} />
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="puzzle-actions">
        {onCancel && (
          <button type="button" className="btn-puzzle-secondary" onClick={onCancel}>
            Back
          </button>
        )}
        <button type="button" className="btn-puzzle-verify" onClick={handleGridVerify}>
          Verify &amp; Dismiss
        </button>
      </div>
    </div>
  )
}
