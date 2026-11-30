import { useState } from 'react'
import { BellRing, Bug, Puzzle, Vibrate } from 'lucide-react'
import './DebugPage.css'

interface DebugPageProps {
  onTriggerAlarm: (options: { bed_shaker: boolean; require_puzzle: boolean }) => Promise<void>
}

export function DebugPage({ onTriggerAlarm }: DebugPageProps) {
  const [bedShaker, setBedShaker] = useState(false)
  const [requirePuzzle, setRequirePuzzle] = useState(false)
  const [isTriggering, setIsTriggering] = useState(false)

  const handleTrigger = async () => {
    setIsTriggering(true)
    try {
      await onTriggerAlarm({ bed_shaker: bedShaker, require_puzzle: requirePuzzle })
    } finally {
      setIsTriggering(false)
    }
  }

  return (
    <main className="subpage-container">
      <div className="subpage-header">
        <div className="subpage-title">
          <Bug size={32} className="subpage-title-icon" />
          <div>
            <h1>Debug Area</h1>
            <p>Test alarm triggers and dismissal behavior</p>
          </div>
        </div>
      </div>

      <section className="page-card debug-card">
        <h2 className="section-heading">Alarm Trigger Test</h2>
        <p className="debug-description">
          Immediately set off an alarm on the display with the options selected below.
        </p>

        <div className="debug-options-row">
          <button
            type="button"
            className={`debug-option-btn ${bedShaker ? 'active' : ''}`}
            aria-pressed={bedShaker}
            onClick={() => setBedShaker((prev) => !prev)}
          >
            <Vibrate size={22} />
            <span>Bed Shaker</span>
          </button>

          <button
            type="button"
            className={`debug-option-btn ${requirePuzzle ? 'active' : ''}`}
            aria-pressed={requirePuzzle}
            onClick={() => setRequirePuzzle((prev) => !prev)}
          >
            <Puzzle size={22} />
            <span>Dismiss Puzzle</span>
          </button>
        </div>

        <button
          type="button"
          className="touch-btn debug-trigger-btn"
          onClick={handleTrigger}
          disabled={isTriggering}
        >
          <BellRing size={28} />
          <span>{isTriggering ? 'Triggering Alarm...' : 'Trigger Alarm Now'}</span>
        </button>
      </section>
    </main>
  )
}
