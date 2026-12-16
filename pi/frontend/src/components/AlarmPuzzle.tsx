import { useRef, useState } from 'react'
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

export interface TriviaQuestion {
  question: string
  options: string[]
  correctIndex: number
}

/**
 * Customize your personal / couple trivia questions here!
 */
export const TRIVIA_QUESTIONS: TriviaQuestion[] = [
  {
    question: 'What is the name of the resturant we went to on our first date?',
    options: ['9 Irish Brothers', 'Ripple & Co', 'Town & Gown Bistro', 'East End Grill'],
    correctIndex: 1,
  },
  {
    question: 'How much do I love you?',
    options: ['A little bit', 'To the moon & back', 'An infinite amount', 'A lot'],
    correctIndex: 2,
  },
  {
    question: 'Where did we say I love you?',
    options: ['On Morse Reservoir', 'In the car', 'At your house', 'On the walking bridge'],
    correctIndex: 0,
  },
  {
    question: 'Who liked eachother first?',
    options: ['Jacob', 'Jacob', 'Jacob', 'Mackenzie'],
    correctIndex: 3,
  },
]

type PuzzleKind = 'grid' | 'memory' | 'trivia'

interface GridPuzzleData {
  target: GridItemType
  tiles: GridItemType[]
  targetIndices: number[]
}

interface MemoryCard {
  id: number
  item: GridItemType
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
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
  const targetIndices = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8])
    .slice(0, targetCount)
    .sort((a, b) => a - b)
  const targetSet = new Set(targetIndices)

  const tiles: GridItemType[] = Array.from({ length: 9 }, (_, idx) => {
    if (targetSet.has(idx)) return target
    return distractors[Math.floor(Math.random() * distractors.length)]
  })

  return { target, tiles, targetIndices }
}

function createMemoryCards(): MemoryCard[] {
  const chosen = shuffle(GRID_ITEMS).slice(0, 3)
  const doubled = [...chosen, ...chosen]
  return shuffle(doubled).map((item, id) => ({ id, item }))
}

function pickRandomTrivia(): TriviaQuestion {
  return TRIVIA_QUESTIONS[Math.floor(Math.random() * TRIVIA_QUESTIONS.length)]
}

function pickRandomPuzzleKind(): PuzzleKind {
  const kinds: PuzzleKind[] = ['grid', 'memory', 'trivia']
  return kinds[Math.floor(Math.random() * kinds.length)]
}

const MIN_PUZZLE_SECONDS = 15

interface AlarmPuzzleProps {
  onSolved: () => void
  onCancel?: () => void
}

export function AlarmPuzzle({ onSolved, onCancel }: AlarmPuzzleProps) {
  const startedAtRef = useRef<number>(Date.now())
  const [puzzleKind, setPuzzleKind] = useState<PuzzleKind>(() => pickRandomPuzzleKind())
  const [puzzle, setPuzzle] = useState<GridPuzzleData>(() => createGridPuzzle())
  const [selectedTiles, setSelectedTiles] = useState<number[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  // Memory match state
  const [memoryCards, setMemoryCards] = useState<MemoryCard[]>(() => createMemoryCards())
  const [flippedIndices, setFlippedIndices] = useState<number[]>([])
  const [matchedKeys, setMatchedKeys] = useState<string[]>([])
  const [isCheckingPair, setIsCheckingPair] = useState(false)

  // Trivia state
  const [trivia, setTrivia] = useState<TriviaQuestion>(() => pickRandomTrivia())

  const loadNextPuzzle = (reason: string) => {
    const nextKind = pickRandomPuzzleKind()
    setPuzzleKind(nextKind)
    setPuzzle(createGridPuzzle())
    setSelectedTiles([])
    setMemoryCards(createMemoryCards())
    setFlippedIndices([])
    setMatchedKeys([])
    setIsCheckingPair(false)
    setTrivia(pickRandomTrivia())
    setErrorMsg(null)
    setStatusMsg(reason)
  }

  const handlePuzzleCompleted = () => {
    const elapsed = (Date.now() - startedAtRef.current) / 1000
    if (elapsed >= MIN_PUZZLE_SECONDS) {
      onSolved()
      return
    }
    loadNextPuzzle('')
  }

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
      setStatusMsg(null)
      setErrorMsg('Not quite — try this new grid!')
      setSelectedTiles([])
      setPuzzle(createGridPuzzle())
      return
    }
    handlePuzzleCompleted()
  }

  const handleFlipCard = (idx: number) => {
    if (isCheckingPair) return
    const card = memoryCards[idx]
    if (matchedKeys.includes(card.item.key) || flippedIndices.includes(idx)) return

    const nextFlipped = [...flippedIndices, idx]
    setFlippedIndices(nextFlipped)

    if (nextFlipped.length === 2) {
      const [firstIdx, secondIdx] = nextFlipped
      const firstCard = memoryCards[firstIdx]
      const secondCard = memoryCards[secondIdx]
      setIsCheckingPair(true)

      if (firstCard.item.key === secondCard.item.key) {
        const nextMatched = [...matchedKeys, firstCard.item.key]
        setMatchedKeys(nextMatched)
        setFlippedIndices([])
        setIsCheckingPair(false)
        if (nextMatched.length === 3) {
          window.setTimeout(handlePuzzleCompleted, 350)
        }
      } else {
        window.setTimeout(() => {
          setFlippedIndices([])
          setIsCheckingPair(false)
        }, 650)
      }
    }
  }

  const handleTriviaSelect = (idx: number) => {
    if (idx === trivia.correctIndex) {
      handlePuzzleCompleted()
      return
    }
    setStatusMsg(null)
    setErrorMsg('Not quite — try another answer!')
  }

  if (puzzleKind === 'memory') {
    return (
      <div className="alarm-puzzle-container">
        <div className="grid-prompt-header">
          <strong>Memory Match</strong>
          <span>Find all 3 matching pairs ({matchedKeys.length}/3)</span>
        </div>
        {statusMsg && <div className="puzzle-status">{statusMsg}</div>}

        <div className="captcha-grid">
          {memoryCards.map((card, idx) => {
            const isMatched = matchedKeys.includes(card.item.key)
            const isRevealed = isMatched || flippedIndices.includes(idx)
            return (
              <button
                key={card.id}
                type="button"
                className={`captcha-tile ${isRevealed ? 'selected' : 'memory-hidden'}`}
                style={{ backgroundColor: isRevealed ? card.item.bg : undefined }}
                aria-label={isRevealed ? card.item.label : `Hidden card ${idx + 1}`}
                onClick={() => handleFlipCard(idx)}
              >
                {isRevealed ? (
                  <>
                    <img
                      src={card.item.src}
                      alt={card.item.label}
                      className="captcha-tile-img"
                      width={64}
                      height={64}
                    />
                    {isMatched && (
                      <span className="captcha-check">
                        <Check size={16} />
                      </span>
                    )}
                  </>
                ) : (
                  <span className="memory-card-back">?</span>
                )}
              </button>
            )
          })}
        </div>

        {onCancel && (
          <div className="puzzle-actions">
            <button type="button" className="btn-puzzle-secondary" onClick={onCancel}>
              Back
            </button>
          </div>
        )}
      </div>
    )
  }

  if (puzzleKind === 'trivia') {
    return (
      <div className="alarm-puzzle-container">
        <div className="grid-prompt-header">
          <strong>{trivia.question}</strong>
          <span>Tap the right answer to dismiss</span>
        </div>
        {statusMsg && <div className="puzzle-status">{statusMsg}</div>}
        {errorMsg && <div className="puzzle-error">{errorMsg}</div>}

        <div className="trivia-options">
          {trivia.options.map((opt, idx) => (
            <button
              key={opt}
              type="button"
              className="trivia-option-btn"
              onClick={() => handleTriviaSelect(idx)}
            >
              {opt}
            </button>
          ))}
        </div>

        {onCancel && (
          <div className="puzzle-actions">
            <button type="button" className="btn-puzzle-secondary" onClick={onCancel}>
              Back
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="alarm-puzzle-container">
      <div className="grid-prompt-header">
        <strong>{puzzle.target.prompt}</strong>
        <span>Select all matching squares</span>
      </div>
      {statusMsg && <div className="puzzle-status">{statusMsg}</div>}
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
