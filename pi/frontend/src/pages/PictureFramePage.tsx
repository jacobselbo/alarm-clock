import { useEffect, useState } from 'react'
import { Timer } from 'lucide-react'
import alarmPixelArt from '../assets/pixelart_exports/alarm.png'
import alarmAndFramePixelArt from '../assets/pixelart_exports/alarm_and_frame.png'
import cloudsPixelArt from '../assets/pixelart_exports/clouds.png'
import heartPixelArt from '../assets/pixelart_exports/heart.png'
import moonPixelArt from '../assets/pixelart_exports/moon.png'
import rainPixelArt from '../assets/pixelart_exports/rain.png'
import snowPixelArt from '../assets/pixelart_exports/snow.png'
import sunPixelArt from '../assets/pixelart_exports/sun.png'
import type { ActiveTimer, Alarm, BackgroundPhoto, IdleBehavior, PhotoTransition, WeatherInfo } from '../types'
import { formatAlarmTime, formatTimerRemaining } from '../utils/time'
import './PictureFramePage.css'

export const DEFAULT_REUNION_DATES = ['2027-03-15', '2027-04-25']

function getNextReunionLabel(dates: string[], now: Date): string | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const parsed = dates
    .map((raw) => {
      const [y, m, d] = raw.split('-').map(Number)
      if (!y || !m || !d) return null
      return new Date(y, m - 1, d)
    })
    .filter((d): d is Date => d !== null && !Number.isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime())

  for (const target of parsed) {
    const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    if (diffDays === 0) return 'See you today!'
    if (diffDays === 1) return '1 day'
    if (diffDays > 1) return `${diffDays} days`
  }
  return null
}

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
  weather: WeatherInfo | null
  activeTimer: ActiveTimer | null
  now: Date
  reunionDates: string[]
  showPhotoTitle: boolean
  showPhotoLocation: boolean
  showPhotoMessage: boolean
  showWeatherPill: boolean
  showNextDatePill: boolean
  onOpenAlarms: () => void
}

function WeatherIcon({ weather }: { weather: WeatherInfo }) {
  switch (weather.condition) {
    case 'sunny':
      return weather.is_day ? (
        <img src={sunPixelArt} alt="" className="pixel-art" width={16} height={16} />
      ) : (
        <img src={moonPixelArt} alt="" className="pixel-art" width={16} height={16} />
      )
    case 'raining':
    case 'storm':
      return <img src={rainPixelArt} alt="" className="pixel-art" width={16} height={16} />
    case 'snowing':
      return <img src={snowPixelArt} alt="" className="pixel-art" width={16} height={16} />
    case 'partly-cloudy':
    case 'fog':
    case 'cloudy':
    default:
      return <img src={cloudsPixelArt} alt="" className="pixel-art" width={16} height={16} />
  }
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
  weather,
  activeTimer,
  now,
  reunionDates,
  showPhotoTitle,
  showPhotoLocation,
  showPhotoMessage,
  showWeatherPill,
  showNextDatePill,
  onOpenAlarms,
}: PictureFramePageProps) {
  const [photoIndex, setPhotoIndex] = useState(0)

  useEffect(() => {
    if (photos.length <= 1) return
    const nextPhoto = photos[(photoIndex + 1) % photos.length]
    if (!nextPhoto) return
    const img = new Image()
    img.src = nextPhoto.url
  }, [photos, photoIndex])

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
  const reunionLabel = showNextDatePill
    ? getNextReunionLabel(reunionDates.length ? reunionDates : DEFAULT_REUNION_DATES, now)
    : null
  const timerRemaining = activeTimer ? formatTimerRemaining(activeTimer.ends_at, now) : null

  return (
    <main className="picture-frame-page">
      {currentPhoto && (
        <div className="picture-frame-backdrop">
          <img
            key={currentPhoto.id}
            src={currentPhoto.url}
            alt={currentPhoto.caption || 'Background photo'}
            className={`picture-frame-img transition-${photoTransition}`}
            style={{
              objectFit: currentPhoto.fit === 'contain' ? 'contain' : 'cover',
              objectPosition: `${currentPhoto.crop_x ?? 50}% ${currentPhoto.crop_y ?? 50}%`,
            }}
          />
          <div className={`picture-frame-scrim ${hideAllOverlay ? 'idle-hidden' : ''}`} />
        </div>
      )}

      <div className={`picture-frame-meta ${hideAllOverlay || hideControlsOnly ? 'idle-hidden' : ''}`}>
        {showPhotoTitle && currentPhoto?.caption && (
          <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.caption}</span>
        )}
        {showPhotoLocation && currentPhoto?.location && (
          <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.location}</span>
        )}
        {showPhotoMessage && currentPhoto?.message && (
          <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.message}</span>
        )}
        {showWeatherPill && weather?.available && weather.temperature !== null && (
          <span className="picture-frame-alarm pixel-frame-sm">
            <WeatherIcon weather={weather} />
            {weather.temperature}
            {weather.unit}
          </span>
        )}
        {reunionLabel && (
          <span className="picture-frame-alarm pixel-frame-sm">
            <img src={heartPixelArt} alt="" className="pixel-art" width={16} height={16} />
            {reunionLabel}
          </span>
        )}
        {timerRemaining && (
          <span className="picture-frame-alarm pixel-frame-sm">
            <Timer size={16} />
            {timerRemaining}
          </span>
        )}
        {nextAlarm && (
          <span className="picture-frame-alarm pixel-frame-sm">
            <img src={alarmPixelArt} alt="" className="pixel-art" width={16} height={16} />
            {formatAlarmTime(nextAlarm.time, is24Hour)}
          </span>
        )}
      </div>

      <div className={`picture-frame-overlay ${hideAllOverlay ? 'idle-hidden' : ''}`}>
        <div className="picture-frame-info">
          <div className="picture-frame-time">
            <span>
              {displayHours}:{minutes}
            </span>
            {!is24Hour && <span className="picture-frame-ampm">{ampm}</span>}
          </div>
          <div className="picture-frame-date">{dateString}</div>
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
