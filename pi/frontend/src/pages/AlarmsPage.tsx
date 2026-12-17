import React, { useState } from 'react'
import { CalendarOff, Moon, Plus, Puzzle, Timer, Trash2, Vibrate, X } from 'lucide-react'
import alarmPixelArt from '../assets/pixelart_exports/alarm.png'
import { PageHeader } from '../components/PageHeader'
import { TimeSelector } from '../components/TimeSelector'
import { VirtualKeyboard } from '../components/VirtualKeyboard'
import type { ActiveTimer, Alarm } from '../types'
import { ALL_DAYS, formatAlarmTime, formatTimerRemaining } from '../utils/time'
import './AlarmsPage.css'

interface AlarmsPageProps {
  alarms: Alarm[]
  enabledAlarmsCount: number
  is24Hour: boolean
  activeTimer: ActiveTimer | null
  now: Date
  nightDimEnabled: boolean
  isNightModeActive: boolean
  onToggleNightMode: () => void
  onStartTimer: (minutes: number) => void
  onCancelTimer: () => void
  onToggleAlarm: (id: string) => void
  onSkipNextAlarm: (id: string) => void
  onUpdateAlarmOptions: (
    id: string,
    updates: { bed_shaker?: boolean; require_puzzle?: boolean }
  ) => void
  onDeleteAlarm: (id: string) => void
  onAddAlarm: (alarm: {
    time: string
    label: string
    days: string[]
    bed_shaker: boolean
    require_puzzle: boolean
  }) => Promise<boolean>
}

export function AlarmsPage({
  alarms,
  enabledAlarmsCount,
  is24Hour,
  activeTimer,
  now,
  nightDimEnabled,
  isNightModeActive,
  onToggleNightMode,
  onStartTimer,
  onCancelTimer,
  onToggleAlarm,
  onSkipNextAlarm,
  onUpdateAlarmOptions,
  onDeleteAlarm,
  onAddAlarm,
}: AlarmsPageProps) {
  const [newTime, setNewTime] = useState('07:00')
  const [newLabel, setNewLabel] = useState('Morning Alarm')
  const [newDays, setNewDays] = useState<string[]>(['mon', 'tue', 'wed', 'thu', 'fri'])
  const [newBedShaker, setNewBedShaker] = useState(false)
  const [newRequirePuzzle, setNewRequirePuzzle] = useState(false)
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)

  const toggleDay = (day: string) => {
    setNewDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const created = await onAddAlarm({
      time: newTime,
      label: newLabel || 'Alarm',
      days: newDays,
      bed_shaker: newBedShaker,
      require_puzzle: newRequirePuzzle,
    })
    if (created) {
      setNewLabel('Alarm')
      setNewBedShaker(false)
      setNewRequirePuzzle(false)
    }
  }

  return (
    <main className="subpage-container">
      <PageHeader
        icon={<img src={alarmPixelArt} alt="" className="pixel-art" width={32} height={32} />}
        title="Alarms"
        subtitle={`${enabledAlarmsCount} active ${enabledAlarmsCount === 1 ? 'alarm' : 'alarms'}`}
      />

      <div className="alarms-page-grid">
        <section className="page-card pixel-frame alarms-list-card">
          <h2 className="section-heading">Scheduled Alarms</h2>
          {alarms.length === 0 ? (
            <div className="empty-alarms-state">
              <img src={alarmPixelArt} alt="" className="pixel-art" width={48} height={48} />
              <p>No alarms set yet. Create one on the right.</p>
            </div>
          ) : (
            <div className="alarm-list">
              {alarms.map((alarm) => (
                <div
                  key={alarm.id}
                  className={`alarm-card pixel-frame-sm ${alarm.enabled ? '' : 'disabled'}`}
                >
                  <div className="alarm-info-col">
                    <div className="alarm-info-time">
                      {formatAlarmTime(alarm.time, is24Hour)}
                    </div>
                    <div className="alarm-info-label">{alarm.label}</div>
                    <div className="alarm-info-days">
                      {alarm.days.length === 0
                        ? 'Once'
                        : alarm.days.length === 7
                          ? 'Every day'
                          : alarm.days.join(', ')}
                    </div>
                    <div className="alarm-option-chips">
                      <button
                        type="button"
                        className={`chip-btn ${alarm.bed_shaker ? 'active' : ''}`}
                        aria-pressed={Boolean(alarm.bed_shaker)}
                        onClick={() =>
                          onUpdateAlarmOptions(alarm.id, {
                            bed_shaker: !alarm.bed_shaker,
                          })
                        }
                      >
                        <Vibrate size={18} />
                        <span>Bed Shaker</span>
                      </button>
                      <button
                        type="button"
                        className={`chip-btn ${alarm.require_puzzle ? 'active' : ''}`}
                        aria-pressed={Boolean(alarm.require_puzzle)}
                        onClick={() =>
                          onUpdateAlarmOptions(alarm.id, {
                            require_puzzle: !alarm.require_puzzle,
                          })
                        }
                      >
                        <Puzzle size={18} />
                        <span>Puzzle</span>
                      </button>
                      {alarm.days.length > 0 && alarm.enabled && (
                        <button
                          type="button"
                          className={`chip-btn ${alarm.skip_date ? 'active-skip' : ''}`}
                          aria-pressed={Boolean(alarm.skip_date)}
                          onClick={() => onSkipNextAlarm(alarm.id)}
                        >
                          <CalendarOff size={18} />
                          <span>
                            {alarm.skip_date ? `Skipping ${alarm.skip_date}` : 'Skip Next'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="alarm-card-actions">
                    <label className="toggle-switch" aria-label={`Toggle ${alarm.label}`}>
                      <input
                        type="checkbox"
                        checked={alarm.enabled}
                        onChange={() => onToggleAlarm(alarm.id)}
                      />
                      <span className="toggle-slider" />
                    </label>
                    <button
                      type="button"
                      className="touch-icon-delete"
                      onClick={() => onDeleteAlarm(alarm.id)}
                      aria-label={`Delete ${alarm.label}`}
                    >
                      <Trash2 size={24} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="alarms-right-col">
          <section className="page-card pixel-frame add-alarm-card">
            <h2 className="section-heading">Add Alarm</h2>
          <form onSubmit={handleSubmit} className="add-alarm-form">
            <div className="form-group">
              <label>Time</label>
              <TimeSelector
                value={newTime}
                is24Hour={is24Hour}
                onChange={setNewTime}
              />
            </div>
            <div className="form-group">
              <label htmlFor="new-alarm-label">Label</label>
              <input
                id="new-alarm-label"
                type="text"
                readOnly
                placeholder="Tap to type label"
                value={newLabel}
                onClick={() => setIsKeyboardOpen(true)}
                style={{ cursor: 'pointer' }}
              />
            </div>
            <div className="form-group">
              <label>Repeat Days</label>
              <div className="days-selector">
                {ALL_DAYS.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    className={`day-chip ${newDays.includes(d.key) ? 'selected' : ''}`}
                    onClick={() => toggleDay(d.key)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label>Alarm Options</label>
              <div className="alarm-option-chips">
                <button
                  type="button"
                  className={`chip-btn chip-btn-lg ${newBedShaker ? 'active' : ''}`}
                  aria-pressed={newBedShaker}
                  onClick={() => setNewBedShaker((prev) => !prev)}
                >
                  <Vibrate size={20} />
                  <span>Bed Shaker</span>
                </button>
                <button
                  type="button"
                  className={`chip-btn chip-btn-lg ${newRequirePuzzle ? 'active' : ''}`}
                  aria-pressed={newRequirePuzzle}
                  onClick={() => setNewRequirePuzzle((prev) => !prev)}
                >
                  <Puzzle size={20} />
                  <span>Puzzle</span>
                </button>
              </div>
            </div>
            <button type="submit" className="touch-btn touch-btn-primary">
              <Plus size={24} />
              <span>Add Alarm</span>
            </button>
          </form>
        </section>

        <section className="page-card pixel-frame">
          <h2 className="section-heading">Quick Nap Timer</h2>
          {activeTimer ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.95rem', fontWeight: 700 }}>
                <Timer size={22} />
                <span>
                  {activeTimer.label}: {formatTimerRemaining(activeTimer.ends_at, now) ?? '0:00'}
                </span>
              </div>
              <button type="button" className="chip-btn" onClick={onCancelTimer}>
                <X size={18} />
                <span>Cancel Timer</span>
              </button>
            </div>
          ) : (
            <div className="alarm-option-chips" style={{ marginTop: 0 }}>
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className="chip-btn chip-btn-lg"
                  onClick={() => onStartTimer(mins)}
                >
                  <Timer size={18} />
                  <span>{mins}m</span>
                </button>
              ))}
            </div>
          )}
        </section>
        <section className="page-card pixel-frame">
          <h2 className="section-heading">Night Mode</h2>
          <div className="alarm-option-chips" style={{ marginTop: 0 }}>
            <button
              type="button"
              className={`chip-btn chip-btn-lg ${isNightModeActive ? 'active' : ''}`}
              disabled={!nightDimEnabled && !isNightModeActive}
              onClick={onToggleNightMode}
            >
              <Moon size={18} />
              <span>{isNightModeActive ? 'Exit Night Mode' : 'Start Night Mode'}</span>
            </button>
          </div>
        </section>
        </div>
      </div>

      <VirtualKeyboard
        isOpen={isKeyboardOpen}
        value={newLabel}
        label="Alarm Label"
        onChange={setNewLabel}
        onClose={() => setIsKeyboardOpen(false)}
      />
    </main>
  )
}
