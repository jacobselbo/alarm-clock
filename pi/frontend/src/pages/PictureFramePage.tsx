import { useEffect, useState } from 'react'
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react'
import alarmPixelArt from '../assets/pixelart_exports/alarm.png'
import alarmAndFramePixelArt from '../assets/pixelart_exports/alarm_and_frame.png'
import type { Alarm, BackgroundPhoto, IdleBehavior, PhotoTransition, WeatherInfo } from '../types'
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
  weather: WeatherInfo | null
  onOpenAlarms: () => void
}

function WeatherIcon({ weather }: { weather: WeatherInfo }) {
  switch (weather.condition) {
    case 'sunny':
      return weather.is_day ? <Sun size={16} /> : <Moon size={16} />
    case 'partly-cloudy':
      return <CloudSun size={16} />
    case 'fog':
      return <CloudFog size={16} />
    case 'raining':
      return <CloudRain size={16} />
    case 'storm':
      return <CloudLightning size={16} />
    case 'snowing':
      return <CloudSnow size={16} />
    case 'cloudy':
    default:
      return <Cloud size={16} />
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
  onOpenAlarms,
}: PictureFramePageProps) {
  const [photoIndex, setPhotoIndex] = useState(0)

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

      <div className={`picture-frame-meta ${hideAllOverlay || hideControlsOnly ? 'idle-hidden' : ''}`}>
        {currentPhoto?.caption && (
          <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.caption}</span>
        )}
        {currentPhoto?.location && (
          <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.location}</span>
        )}
        {currentPhoto?.message && (
          <span className="picture-frame-caption pixel-frame-sm">{currentPhoto.message}</span>
        )}
        {weather?.available && weather.temperature !== null && (
          <span className="picture-frame-alarm pixel-frame-sm">
            <WeatherIcon weather={weather} />
            {weather.temperature}
            {weather.unit}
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
