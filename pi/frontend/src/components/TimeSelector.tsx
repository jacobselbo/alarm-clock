import { ChevronDown, ChevronUp } from 'lucide-react'
import './TimeSelector.css'

interface TimeSelectorProps {
  value: string // "HH:MM" (24-hour)
  is24Hour: boolean
  onChange: (nextTime: string) => void
}

const MINUTE_PRESETS = [0, 15, 30, 45]

function parseTime(value: string): { hour24: number; minute: number } {
  const [hRaw, mRaw] = value.split(':')
  const h = Number(hRaw)
  const m = Number(mRaw)
  return {
    hour24: Number.isFinite(h) ? ((h % 24) + 24) % 24 : 7,
    minute: Number.isFinite(m) ? ((m % 60) + 60) % 60 : 0,
  }
}

function formatHHMM(hour24: number, minute: number): string {
  return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function TimeSelector({ value, is24Hour, onChange }: TimeSelectorProps) {
  const { hour24, minute } = parseTime(value)
  const isPm = hour24 >= 12
  const displayHour = is24Hour ? hour24 : hour24 % 12 || 12

  const stepHour = (delta: number) => {
    if (is24Hour) {
      const nextHour24 = (hour24 + delta + 24) % 24
      onChange(formatHHMM(nextHour24, minute))
      return
    }
    const base12 = hour24 % 12
    const next12 = (base12 + delta + 12) % 12
    const nextHour24 = isPm ? next12 + 12 : next12
    onChange(formatHHMM(nextHour24, minute))
  }

  const stepMinute = (delta: number) => {
    const nextMinute = (minute + delta + 60) % 60
    onChange(formatHHMM(hour24, nextMinute))
  }

  const setPeriod = (targetPm: boolean) => {
    if (targetPm === isPm) return
    const nextHour24 = targetPm ? hour24 + 12 : hour24 - 12
    onChange(formatHHMM(nextHour24, minute))
  }

  return (
    <div className="time-selector" role="group" aria-label="Alarm Time">
      <div className="time-selector-main">
        <div className="time-unit">
          <button
            type="button"
            className="time-step-btn"
            aria-label="Increase hour"
            onClick={() => stepHour(1)}
          >
            <ChevronUp size={22} />
          </button>
          <div className="time-unit-value">{String(displayHour).padStart(2, '0')}</div>
          <button
            type="button"
            className="time-step-btn"
            aria-label="Decrease hour"
            onClick={() => stepHour(-1)}
          >
            <ChevronDown size={22} />
          </button>
        </div>

        <div className="time-colon" aria-hidden="true">:</div>

        <div className="time-unit">
          <button
            type="button"
            className="time-step-btn"
            aria-label="Increase minute"
            onClick={() => stepMinute(1)}
          >
            <ChevronUp size={22} />
          </button>
          <div className="time-unit-value">{String(minute).padStart(2, '0')}</div>
          <button
            type="button"
            className="time-step-btn"
            aria-label="Decrease minute"
            onClick={() => stepMinute(-1)}
          >
            <ChevronDown size={22} />
          </button>
        </div>

        {!is24Hour && (
          <div className="time-period-toggle" role="group" aria-label="AM or PM">
            <button
              type="button"
              className={`time-period-btn ${!isPm ? 'active' : ''}`}
              aria-pressed={!isPm}
              onClick={() => setPeriod(false)}
            >
              AM
            </button>
            <button
              type="button"
              className={`time-period-btn ${isPm ? 'active' : ''}`}
              aria-pressed={isPm}
              onClick={() => setPeriod(true)}
            >
              PM
            </button>
          </div>
        )}
      </div>

      <div className="time-minute-presets" role="group" aria-label="Minute presets">
        {MINUTE_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`time-preset-btn ${minute === preset ? 'active' : ''}`}
            aria-pressed={minute === preset}
            onClick={() => onChange(formatHHMM(hour24, preset))}
          >
            :{String(preset).padStart(2, '0')}
          </button>
        ))}
      </div>
    </div>
  )
}
