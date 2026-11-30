import { useEffect, useState } from 'react'
import { AlarmClock, Bell } from 'lucide-react'
import type { Alarm, BackgroundPhoto, PhotoTransition } from '../types'
import { formatAlarmTime } from '../utils/time'
import './PictureFramePage.css'

interface PictureFramePageProps {
  photos: BackgroundPhoto[]
  photoTransition: PhotoTransition
  photoIntervalSeconds: number
  displayHours: string
  minutes: string
  ampm: string
  dateString: string
  is24Hour: boolean
  nextAlarm: Alarm | null
  enabledAlarmsCount: number
  onOpenAlarms: () => void
}

export function PictureFramePage({
  photos,
  photoTransition,
  photoIntervalSeconds,
  displayHours,
  minutes,
  ampm,
  dateString,
  is24Hour,
  nextAlarm,
  enabledAlarmsCount,
  onOpenAlarms,
}: PictureFramePageProps) {
  const [photoIndex, setPhotoIndex] = useState(0)

  useEffect(() => {
    if (photos.length <= 1) return
    const interval = setInterval(() => {
      setPhotoIndex((prev) => (prev + 1) % photos.length)
    }, photoIntervalSeconds * 1000)
    return () => clearInterval(interval)
  }, [photos.length, photoIntervalSeconds])

  const currentPhoto = photos.length > 0 ? photos[photoIndex % photos.length] : null

  return (
    <main className="picture-frame-page">
      {currentPhoto && (
        <div className="picture-frame-backdrop">
          <img
            key={currentPhoto.id}
            src={currentPhoto.url}
            alt={currentPhoto.caption}
            className={`picture-frame-img transition-${photoTransition}`}
          />
          <div className="picture-frame-scrim" />
        </div>
      )}

      <div className="picture-frame-overlay">
        <div className="picture-frame-info">
          <div className="picture-frame-time">
            <span>
              {displayHours}:{minutes}
            </span>
            {!is24Hour && <span className="picture-frame-ampm">{ampm}</span>}
          </div>
          <div className="picture-frame-date">{dateString}</div>
          <div className="picture-frame-meta">
            {currentPhoto && (
              <span className="picture-frame-caption">{currentPhoto.caption}</span>
            )}
            {nextAlarm && (
              <span className="picture-frame-alarm">
                <Bell size={16} />
                {formatAlarmTime(nextAlarm.time, is24Hour)}
              </span>
            )}
          </div>
        </div>

        <div className="picture-frame-actions">
          <button
            type="button"
            className="touch-btn touch-btn-alarm-cta"
            onClick={onOpenAlarms}
          >
            <AlarmClock size={30} />
            <span>Alarms</span>
            <span className="alarm-count-badge">{enabledAlarmsCount}</span>
          </button>
        </div>
      </div>
    </main>
  )
}
