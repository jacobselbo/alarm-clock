import { useState } from 'react'
import { Car, Check, Cloud, Coffee, Delete, Star, Sun, Trees } from 'lucide-react'
import './AlarmPuzzle.css'

type PuzzleKind = 'math' | 'grid'

interface MathPuzzleData {
  kind: 'math'
  prompt: string
  answer: number
}

interface GridItemType {
  key: string
  label: string
  color: string
  bg: string
}

const GRID_ITEMS: GridItemType[] = [
  { key: 'sun', label: 'Sun', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
  { key: 'car', label: 'Car', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.14)' },
  { key: 'tree', label: 'Tree', color: '#34d399', bg: 'rgba(52, 211, 153, 0.14)' },
  { key: 'star', label: 'Star', color: '#f472b6', bg: 'rgba(244, 114, 182, 0.14)' },
  { key: 'cloud', label: 'Cloud', color: '#cbd5e1', bg: 'rgba(203, 213, 225, 0.14)' },
  { key: 'coffee', label: 'Coffee', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.14)' },
]

interface GridPuzzleData {
  kind: 'grid'
  target: GridItemType
  tiles: GridItemType[]
  targetIndices: number[]
}

type PuzzleData = MathPuzzleData | GridPuzzleData

function renderGridIcon(key: string, color: string) {
  switch (key) {
    case 'sun':
      return <Sun size={42} color={color} />
    case 'car':
      return <Car size={42} color={color} />
    case 'tree':
      return <Trees size={42} color={color} />
    case 'star':
      return <Star size={42} color={color} />
    case 'cloud':
      return <Cloud size={42} color={color} />
    default:
      return <Coffee size={42} color={color} />
  }
}

function createMathPuzzle(): MathPuzzleData {
  const opIndex = Math.floor(Math.random() * 3)
  if (opIndex === 0) {
    const a = Math.floor(Math.random() * 35) + 12
    const b = Math.floor(Math.random() * 35) + 11
    return { kind: 'math', prompt: `${a} + ${b} = ?`, answer: a + b }
  }
  if (opIndex === 1) {
    const b = Math.floor(Math.random() * 25) + 10
    const a = b + Math.floor(Math.random() * 35) + 8
    return { kind: 'math', prompt: `${a} − ${b} = ?`, answer: a - b }
  }
  const a = Math.floor(Math.random() * 9) + 3
  const b = Math.floor(Math.random() * 9) + 3
  return { kind: 'math', prompt: `${a} × ${b} = ?`, answer: a * b }
}

function createGridPuzzle(): GridPuzzleData {
  const targetIdx = Math.floor(Math.random() * GRID_ITEMS.length)
  const target = GRID_ITEMS[targetIdx]
  const distractors = GRID_ITEMS.filter((_, idx) => idx !== targetIdx)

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

  return { kind: 'grid', target, tiles, targetIndices }
}

function createRandomPuzzle(kind?: PuzzleKind): PuzzleData {
  const chosen: PuzzleKind = kind ?? (Math.random() < 0.5 ? 'math' : 'grid')
  return chosen === 'math' ? createMathPuzzle() : createGridPuzzle()
}

interface AlarmPuzzleProps {
  onSolved: () => void
  onCancel?: () => void
}

export function AlarmPuzzle({ onSolved, onCancel }: AlarmPuzzleProps) {
  const [puzzle, setPuzzle] = useState<PuzzleData>(() => createRandomPuzzle())
  const [mathInput, setMathInput] = useState('')
  const [selectedTiles, setSelectedTiles] = useState<number[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleKeypadPress = (digit: string) => {
    setErrorMsg(null)
    setMathInput((prev) => (prev.length >= 4 ? prev : prev + digit))
  }

  const handleMathSubmit = () => {
    if (puzzle.kind !== 'math') return
    if (mathInput.trim() === '' || Number(mathInput) !== puzzle.answer) {
      setErrorMsg('Incorrect answer — try again!')
      setMathInput('')
      return
    }
    onSolved()
  }

  const toggleTile = (idx: number) => {
    setErrorMsg(null)
    setSelectedTiles((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    )
  }

  const handleGridVerify = () => {
    if (puzzle.kind !== 'grid') return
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
      {puzzle.kind === 'math' ? (
        <>
          <div className="puzzle-subtitle">Solve the equation to turn off the alarm</div>
          <div className="math-equation-display">{puzzle.prompt}</div>
          <div className="math-answer-box" aria-live="polite">
            {mathInput || '—'}
          </div>
          {errorMsg && <div className="puzzle-error">{errorMsg}</div>}

          <div className="math-keypad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                className="keypad-btn"
                onClick={() => handleKeypadPress(digit)}
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              className="keypad-btn keypad-btn-muted"
              onClick={() => {
                setErrorMsg(null)
                setMathInput('')
              }}
            >
              Clear
            </button>
            <button
              type="button"
              className="keypad-btn"
              onClick={() => handleKeypadPress('0')}
            >
              0
            </button>
            <button
              type="button"
              className="keypad-btn keypad-btn-muted"
              aria-label="Backspace"
              onClick={() => {
                setErrorMsg(null)
                setMathInput((prev) => prev.slice(0, -1))
              }}
            >
              <Delete size={24} />
            </button>
          </div>

          <div className="puzzle-actions">
            {onCancel && (
              <button type="button" className="btn-puzzle-secondary" onClick={onCancel}>
                Back
              </button>
            )}
            <button
              type="button"
              className="btn-puzzle-verify"
              onClick={handleMathSubmit}
            >
              Submit &amp; Dismiss
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="grid-prompt-header">
            <span>Select all squares with a</span>
            <strong>{puzzle.target.label}</strong>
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
                  {renderGridIcon(tile.key, tile.color)}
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
            <button
              type="button"
              className="btn-puzzle-verify"
              onClick={handleGridVerify}
            >
              Verify &amp; Dismiss
            </button>
          </div>
        </>
      )}
    </div>
  )
}
