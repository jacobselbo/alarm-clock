import { useState } from 'react'
import { BellRing, Bug, Moon, Puzzle, Vibrate } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import './DebugPage.css'

interface DebugPageProps {
  onTriggerAlarm: (options: { bed_shaker: boolean; require_puzzle: boolean }) => Promise<void>
  debugNightMode: boolean
  onToggleDebugNightMode: () => void
}

export function DebugPage({
  onTriggerAlarm,
  debugNightMode,
  onToggleDebugNightMode,
}: DebugPageProps) {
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
      <PageHeader
        icon={<Bug size={32} />}
        title="Debug Area"
        subtitle="Test alarm triggers and dismissal behavior"
      />

      <section className="page-card pixel-frame debug-card">
        <h2 className="section-heading">Alarm Trigger Test</h2>
        <p className="debug-description">
          Immediately set off an alarm on the display with the options selected below.
        </p>

        <div className="debug-options-row">
          <button
            type="button"
            className={`chip-btn debug-option-btn ${bedShaker ? 'active' : ''}`}
            aria-pressed={bedShaker}
            onClick={() => setBedShaker((prev) => !prev)}
          >
            <Vibrate size={22} />
            <span>Bed Shaker</span>
          </button>

          <button
            type="button"
            className={`chip-btn debug-option-btn ${requirePuzzle ? 'active' : ''}`}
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

        <button
          type="button"
          className={`chip-btn debug-option-btn ${debugNightMode ? 'active' : ''}`}
          aria-pressed={debugNightMode}
          onClick={onToggleDebugNightMode}
          style={{ marginTop: '12px', width: '100%', justifyContent: 'center' }}
        >
          <Moon size={22} />
          <span>{debugNightMode ? 'Disable Test Night Mode' : 'Enable Test Night Mode'}</span>
        </button>
      </section>
    </main>
  )
}
