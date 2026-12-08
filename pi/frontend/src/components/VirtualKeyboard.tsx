import { useState } from 'react'
import { ArrowBigUp, Check, Delete, X } from 'lucide-react'
import './VirtualKeyboard.css'

const ROW_1 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p']
const ROW_2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l']
const ROW_3 = ['z', 'x', 'c', 'v', 'b', 'n', 'm']

interface VirtualKeyboardProps {
  isOpen: boolean
  value: string
  label?: string
  maxLength?: number
  onChange: (nextValue: string) => void
  onClose: () => void
}

export function VirtualKeyboard({
  isOpen,
  value,
  label = 'Text Input',
  maxLength = 40,
  onChange,
  onClose,
}: VirtualKeyboardProps) {
  const [isShift, setIsShift] = useState(value.length === 0)

  if (!isOpen) return null

  const handleLetter = (letter: string) => {
    if (value.length >= maxLength) return
    const char = isShift ? letter.toUpperCase() : letter.toLowerCase()
    onChange(value + char)
    if (isShift) {
      setIsShift(false)
    }
  }

  const handleSpace = () => {
    if (value.length >= maxLength) return
    onChange(value + ' ')
  }

  const handleBackspace = () => {
    if (value.length === 0) return
    onChange(value.slice(0, -1))
  }

  return (
    <div className="vkb-backdrop" role="dialog" aria-modal="true" aria-label={label}>
      <div className="vkb-sheet pixel-frame">
        <div className="vkb-header">
          <span className="vkb-label">{label}</span>
          <div className="vkb-header-actions">
            <button
              type="button"
              className="vkb-action-btn"
              onClick={() => onChange('')}
              aria-label="Clear text"
            >
              <X size={16} />
              <span>Clear</span>
            </button>
            <button
              type="button"
              className="vkb-action-btn vkb-done-btn"
              onClick={onClose}
              aria-label="Done"
            >
              <Check size={16} />
              <span>Done</span>
            </button>
          </div>
        </div>

        <div className="vkb-preview" aria-live="polite">
          <span className="vkb-preview-text">{value}</span>
          <span className="vkb-cursor" aria-hidden="true" />
        </div>

        <div className="vkb-rows">
          <div className="vkb-row">
            {ROW_1.map((letter) => (
              <button
                key={letter}
                type="button"
                className="vkb-key"
                onClick={() => handleLetter(letter)}
              >
                {isShift ? letter.toUpperCase() : letter}
              </button>
            ))}
          </div>

          <div className="vkb-row vkb-row-indent">
            {ROW_2.map((letter) => (
              <button
                key={letter}
                type="button"
                className="vkb-key"
                onClick={() => handleLetter(letter)}
              >
                {isShift ? letter.toUpperCase() : letter}
              </button>
            ))}
          </div>

          <div className="vkb-row">
            <button
              type="button"
              className={`vkb-key vkb-key-wide ${isShift ? 'active' : ''}`}
              aria-pressed={isShift}
              aria-label="Shift"
              onClick={() => setIsShift((prev) => !prev)}
            >
              <ArrowBigUp size={22} />
            </button>

            {ROW_3.map((letter) => (
              <button
                key={letter}
                type="button"
                className="vkb-key"
                onClick={() => handleLetter(letter)}
              >
                {isShift ? letter.toUpperCase() : letter}
              </button>
            ))}

            <button
              type="button"
              className="vkb-key vkb-key-wide"
              aria-label="Backspace"
              onClick={handleBackspace}
            >
              <Delete size={20} />
            </button>
          </div>

          <div className="vkb-row">
            <button
              type="button"
              className="vkb-key vkb-key-space"
              onClick={handleSpace}
            >
              SPACE
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
