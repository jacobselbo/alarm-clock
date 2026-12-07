import { useEffect, useRef, useState } from 'react'
import alarmPixelArt from '../assets/pixelart_exports/alarm.png'
import alarmAndFramePixelArt from '../assets/pixelart_exports/alarm_and_frame.png'
import type { Alarm, BackgroundPhoto, IdleBehavior, PhotoTransition } from '../types'
import { formatAlarmTime } from '../utils/time'
import './PictureFramePage.css'

interface PictureFramePageProps {
  photos: BackgroundPhoto[]
  photoTransition: PhotoTransition
  photoIntervalSeconds: number
  isIdle: boolean
  idleBehavior: IdleBehavior
  displayHours: string
  minutes: string
  ampm: string
  dateString: string
  is24Hour: boolean
  nextAlarm: Alarm | null
  onOpenAlarms: () => void
}

export function PictureFramePage({
  photos,
  photoTransition,
  photoIntervalSeconds,
  isIdle,
  idleBehavior,
  displayHours,
  minutes,
  ampm,
  dateString,
  is24Hour,
  nextAlarm,
  onOpenAlarms,
}: PictureFramePageProps) {
  const [photoIndex, setPhotoIndex] = useState(0)
  const metaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    for (const photo of photos) {
      const img = new Image()
      img.src = photo.url
    }
  }, [photos])

  useEffect(() => {
    if (photos.length <= 1) return
    const interval = setInterval(() => {
      setPhotoIndex((prev) => (prev + 1) % photos.length)
    }, photoIntervalSeconds * 1000)
    return () => clearInterval(interval)
  }, [photos.length, photoIntervalSeconds])

  const currentPhoto = photos.length > 0 ? photos[photoIndex % photos.length] : null
  const hideAllOverlay = isIdle && idleBehavior === 'photo-only'
  const hideControlsOnly = isIdle && idleBehavior === 'clock-date'
  const metaOffset = hideControlsOnly && metaRef.current && metaRef.current.offsetHeight > 0
    ? metaRef.current.offsetHeight + 6
    : 0

  return (
    <main className="picture-frame-page">
      {currentPhoto && (
        <div className="picture-frame-backdrop">
          <img
            key={currentPhoto.id}
            src={currentPhoto.url}
            alt={currentPhoto.caption || 'Background photo'}
            className={`picture-frame-img transition-${photoTransition}`}
          />
          <div className={`picture-frame-scrim ${hideAllOverlay ? 'idle-hidden' : ''}`} />
        </div>
      )}

      <div className={`picture-frame-overlay ${hideAllOverlay ? 'idle-hidden' : ''}`}>
        <div
          className="picture-frame-info"
          style={metaOffset > 0 ? { transform: `translateY(${metaOffset}px)` } : undefined}
        >
          <div className="picture-frame-time">
            <span>
              {displayHours}:{minutes}
            </span>
            {!is24Hour && <span className="picture-frame-ampm">{ampm}</span>}
          </div>
          <div className="picture-frame-date">{dateString}</div>
          <div ref={metaRef} className={`picture-frame-meta ${hideControlsOnly ? 'idle-hidden' : ''}`}>
            {currentPhoto?.caption && (
              <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.caption}</span>
            )}
            {currentPhoto?.location && (
              <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.location}</span>
            )}
            {currentPhoto?.message && (
              <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.message}</span>
            )}
            {nextAlarm && (
              <span className="picture-frame-alarm pixel-frame-sm">
                <img src={alarmPixelArt} alt="" className="pixel-art" width={16} height={16} />
                {formatAlarmTime(nextAlarm.time, is24Hour)}
              </span>
            )}
          </div>
        </div>

        <div className={`picture-frame-actions ${hideControlsOnly ? 'idle-hidden' : ''}`}>
          <button
            type="button"
            className="touch-btn touch-btn-secondary touch-btn-icon-only touch-btn-pixel-frame"
            onClick={onOpenAlarms}
            aria-label="Open Alarms"
            title="Alarms"
          >
            <img
              src={alarmAndFramePixelArt}
              alt=""
              className="pixel-art-icon pixel-art-icon-btn"
              width={64}
              height={64}
            />
          </button>
        </div>
      </div>
    </main>
  )
}
