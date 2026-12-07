import { useState } from 'react'
import alarmPixelArt from '../assets/pixelart_exports/alarm.png'
import type { ActiveDisplayState } from '../types'
import { formatAlarmTime } from '../utils/time'
import { AlarmPuzzle } from './AlarmPuzzle'
import './ActiveOverlays.css'

interface ActiveOverlaysProps {
  activeDisplay: ActiveDisplayState
  fallbackTime: string
  is24Hour: boolean
  onSnoozeAlarm: () => void
  onDismissAlarm: () => void
  onDismissCommand: () => void
}

export function ActiveOverlays({
  activeDisplay,
  fallbackTime,
  is24Hour,
  onSnoozeAlarm,
  onDismissAlarm,
  onDismissCommand,
}: ActiveOverlaysProps) {
  const [showPuzzle, setShowPuzzle] = useState(false)

  if (activeDisplay.type === 'clock') {
    return null
  }

  const requiresPuzzle = Boolean(activeDisplay.alarm?.require_puzzle)

  const handleDismissClick = () => {
    if (requiresPuzzle) {
      setShowPuzzle(true)
      return
    }
    onDismissAlarm()
  }

  const handlePuzzleSolved = () => {
    setShowPuzzle(false)
    onDismissAlarm()
  }

  const handleSnooze = () => {
    setShowPuzzle(false)
    onSnoozeAlarm()
  }

  return (
    <>
      {activeDisplay.type === 'alarm' && (
        <div className="overlay-container">
          <div className="alarm-ringing-card pixel-frame">
            <img
              src={alarmPixelArt}
              alt=""
              className="pixel-art ringing-bell-icon"
              width={64}
              height={64}
            />
            <div className="alarm-ringing-time">
              {activeDisplay.alarm?.time
                ? formatAlarmTime(activeDisplay.alarm.time, is24Hour)
                : fallbackTime}
            </div>
            <div className="alarm-ringing-label">
              {activeDisplay.alarm?.label || 'Alarm Ringing!'}
            </div>

            {showPuzzle ? (
              <AlarmPuzzle
                onSolved={handlePuzzleSolved}
                onCancel={() => setShowPuzzle(false)}
              />
            ) : (
              <div className="alarm-actions">
                <button type="button" className="btn-snooze" onClick={handleSnooze}>
                  Snooze
                </button>
                <button type="button" className="btn-dismiss" onClick={handleDismissClick}>
                  {requiresPuzzle ? 'Solve Puzzle to Dismiss' : 'Dismiss'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeDisplay.type === 'message' && (
        <div className="overlay-container">
          <div className="remote-message-card pixel-frame">
            {(activeDisplay.message?.text || activeDisplay.message?.sender) && (
              <div className="remote-message-sender">
                Message from {activeDisplay.message?.sender || 'Server'}
              </div>
            )}
            {activeDisplay.message?.media_url && (
              <img
                src={activeDisplay.message.media_url}
                alt="Remote media"
                className="remote-media-img"
                style={{ marginBottom: activeDisplay.message?.text ? '16px' : '20px' }}
              />
            )}
            {activeDisplay.message?.text && (
              <div className="remote-message-text">{activeDisplay.message.text}</div>
            )}
            <button
              type="button"
              className="touch-btn touch-btn-primary"
              onClick={onDismissCommand}
              style={{ margin: '0 auto' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {activeDisplay.type === 'media' && (
        <div className="overlay-container">
          <div className="remote-media-card pixel-frame">
            {activeDisplay.media?.url && (
              <img
                src={activeDisplay.media.url}
                alt="Remote media"
                className="remote-media-img"
              />
            )}
            {activeDisplay.media?.caption && (
              <div className="remote-media-caption">{activeDisplay.media.caption}</div>
            )}
            <button
              type="button"
              className="touch-btn touch-btn-primary"
              onClick={onDismissCommand}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  )
}
