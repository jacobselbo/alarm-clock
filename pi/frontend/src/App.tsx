import { useEffect, useState, useMemo } from 'react'
import { ArrowLeft, Clock, Image as ImageIcon, Settings } from 'lucide-react'
import { ActiveOverlays } from './components/ActiveOverlays'
import { AlarmsPage } from './pages/AlarmsPage'
import { ClockPage } from './pages/ClockPage'
import { PictureFramePage } from './pages/PictureFramePage'
import { SettingsPage } from './pages/SettingsPage'
import type {
  Alarm,
  ActiveDisplayState,
  BackgroundPhoto,
  MqttStatus,
  PhotoIntervalSeconds,
  PhotoTransition,
  StatusResponse,
} from './types'
import { readStoredBoolean } from './utils/time'
import './App.css'

type PageView = 'clock' | 'alarms' | 'settings'
type DisplayMode = 'clock' | 'picture-frame'

const DEFAULT_MQTT_STATUS: MqttStatus = {
  connected: false,
  status: 'disconnected',
}

function readStoredDisplayMode(): DisplayMode {
  try {
    const raw = localStorage.getItem('alarmClock.displayMode')
    return raw === 'picture-frame' ? 'picture-frame' : 'clock'
  } catch {
    return 'clock'
  }
}

function readStoredPhotoTransition(): PhotoTransition {
  try {
    const raw = localStorage.getItem('alarmClock.photoTransition')
    if (raw === 'fade' || raw === 'slide' || raw === 'zoom' || raw === 'none') {
      return raw
    }
    return 'fade'
  } catch {
    return 'fade'
  }
}

function readStoredPhotoIntervalSeconds(): PhotoIntervalSeconds {
  try {
    const raw = Number(localStorage.getItem('alarmClock.photoIntervalSeconds'))
    if (raw === 10 || raw === 15 || raw === 30 || raw === 60) {
      return raw
    }
    return 15
  } catch {
    return 15
  }
}

export default function App() {
  const [currentTime, setCurrentTime] = useState(new Date())
  const [alarms, setAlarms] = useState<Alarm[]>([])
  const [photos, setPhotos] = useState<BackgroundPhoto[]>([])
  const [activeDisplay, setActiveDisplay] = useState<ActiveDisplayState>({ type: 'clock' })
  const [isBackendConnected, setIsBackendConnected] = useState(false)
  const [mqttStatus, setMqttStatus] = useState<MqttStatus>(DEFAULT_MQTT_STATUS)

  const [activePage, setActivePage] = useState<PageView>('clock')
  const [displayMode, setDisplayMode] = useState<DisplayMode>(() => readStoredDisplayMode())

  // Persisted settings
  const [is24Hour, setIs24Hour] = useState(() => readStoredBoolean('alarmClock.is24Hour', false))
  const [photoTransition, setPhotoTransition] = useState<PhotoTransition>(() =>
    readStoredPhotoTransition()
  )
  const [photoIntervalSeconds, setPhotoIntervalSeconds] = useState<PhotoIntervalSeconds>(() =>
    readStoredPhotoIntervalSeconds()
  )

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.is24Hour', String(is24Hour))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [is24Hour])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.displayMode', displayMode)
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [displayMode])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.photoTransition', photoTransition)
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [photoTransition])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.photoIntervalSeconds', String(photoIntervalSeconds))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [photoIntervalSeconds])

  // Local live clock ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const fetchAlarms = async () => {
    try {
      const res = await fetch('/api/alarms')
      if (res.ok) {
        const data = await res.json()
        setAlarms(data)
      }
    } catch (e) {
      console.warn('Failed to fetch alarms:', e)
    }
  }

  const fetchPhotos = async () => {
    try {
      const res = await fetch('/api/photos')
      if (res.ok) {
        const data = await res.json()
        setPhotos(data)
      }
    } catch (e) {
      console.warn('Failed to fetch background photos:', e)
    }
  }

  // Poll Backend Status
  useEffect(() => {
    fetchAlarms()
    fetchPhotos()

    const pollStatus = async () => {
      try {
        const res = await fetch('/api/status')
        if (res.ok) {
          const data: StatusResponse = await res.json()
          setActiveDisplay(data.display)
          setIsBackendConnected(true)
          if (data.mqtt) {
            setMqttStatus(data.mqtt)
          }
        } else {
          setIsBackendConnected(false)
          setMqttStatus(DEFAULT_MQTT_STATUS)
        }
      } catch {
        setIsBackendConnected(false)
        setMqttStatus(DEFAULT_MQTT_STATUS)
      }
    }

    pollStatus()
    const pollInterval = setInterval(pollStatus, 2000)
    return () => clearInterval(pollInterval)
  }, [])

  const toggleAlarm = async (id: string) => {
    try {
      const res = await fetch(`/api/alarms/${id}/toggle`, { method: 'POST' })
      if (res.ok) {
        const updated = await res.json()
        setAlarms((prev) => prev.map((a) => (a.id === id ? updated : a)))
      }
    } catch (err) {
      console.error(err)
    }
  }

  const deleteAlarm = async (id: string) => {
    try {
      const res = await fetch(`/api/alarms/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setAlarms((prev) => prev.filter((a) => a.id !== id))
      }
    } catch (err) {
      console.error(err)
    }
  }

  const addAlarm = async (alarm: { time: string; label: string; days: string[] }) => {
    try {
      const res = await fetch('/api/alarms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          time: alarm.time,
          label: alarm.label,
          days: alarm.days,
          enabled: true,
        }),
      })
      if (res.ok) {
        const created = await res.json()
        setAlarms((prev) => [...prev, created])
        return true
      }
    } catch (err) {
      console.error(err)
    }
    return false
  }

  const dismissAlarm = async () => {
    await fetch('/api/alarms/active/dismiss', { method: 'POST' })
    setActiveDisplay({ type: 'clock' })
  }

  const snoozeAlarm = async () => {
    await fetch('/api/alarms/active/snooze?minutes=9', { method: 'POST' })
    setActiveDisplay({ type: 'clock' })
    fetchAlarms()
  }

  const dismissCommand = async () => {
    await fetch('/api/commands/dismiss', { method: 'POST' })
    setActiveDisplay({ type: 'clock' })
  }

  const enabledAlarmsCount = useMemo(
    () => alarms.filter((a) => a.enabled).length,
    [alarms]
  )

  const nextAlarm = useMemo(() => {
    const enabledAlarms = alarms.filter((a) => a.enabled)
    if (!enabledAlarms.length) return null
    return [...enabledAlarms].sort((a, b) => a.time.localeCompare(b.time))[0]
  }, [alarms])

  const hoursRaw = currentTime.getHours()
  const minutes = String(currentTime.getMinutes()).padStart(2, '0')
  const seconds = String(currentTime.getSeconds()).padStart(2, '0')
  const ampm = hoursRaw >= 12 ? 'PM' : 'AM'
  const displayHours = is24Hour
    ? String(hoursRaw).padStart(2, '0')
    : String(hoursRaw % 12 || 12)

  const dateString = currentTime.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  const toggleDisplayMode = () => {
    setDisplayMode((prev) => (prev === 'clock' ? 'picture-frame' : 'clock'))
  }

  return (
    <div className="clock-container">
      <header className="top-bar">
        <div className="top-bar-left">
          {activePage !== 'clock' && (
            <button
              type="button"
              className="touch-btn touch-btn-secondary"
              onClick={() => setActivePage('clock')}
            >
              <ArrowLeft size={24} />
              <span>Back to Clock</span>
            </button>
          )}
        </div>

        <div className="nav-actions">
          {activePage === 'clock' && (
            <button
              type="button"
              className="touch-btn touch-btn-secondary touch-btn-icon-only"
              onClick={toggleDisplayMode}
              aria-label={
                displayMode === 'clock'
                  ? 'Switch to Picture Frame Mode'
                  : 'Switch to Alarm Clock Mode'
              }
              title={
                displayMode === 'clock'
                  ? 'Switch to Picture Frame Mode'
                  : 'Switch to Alarm Clock Mode'
              }
            >
              {displayMode === 'clock' ? <ImageIcon size={26} /> : <Clock size={26} />}
            </button>
          )}

          {activePage !== 'settings' && (
            <button
              type="button"
              className="touch-btn touch-btn-secondary touch-btn-icon-only"
              onClick={() => setActivePage('settings')}
              aria-label="Open Settings"
              title="Settings"
            >
              <Settings size={26} />
            </button>
          )}
        </div>
      </header>

      {activePage === 'clock' &&
        (displayMode === 'clock' ? (
          <ClockPage
            displayHours={displayHours}
            minutes={minutes}
            seconds={seconds}
            ampm={ampm}
            dateString={dateString}
            is24Hour={is24Hour}
            nextAlarm={nextAlarm}
            enabledAlarmsCount={enabledAlarmsCount}
            onOpenAlarms={() => setActivePage('alarms')}
          />
        ) : (
          <PictureFramePage
            photos={photos}
            photoTransition={photoTransition}
            photoIntervalSeconds={photoIntervalSeconds}
            displayHours={displayHours}
            minutes={minutes}
            ampm={ampm}
            dateString={dateString}
            is24Hour={is24Hour}
            nextAlarm={nextAlarm}
            enabledAlarmsCount={enabledAlarmsCount}
            onOpenAlarms={() => setActivePage('alarms')}
          />
        ))}

      {activePage === 'alarms' && (
        <AlarmsPage
          alarms={alarms}
          enabledAlarmsCount={enabledAlarmsCount}
          is24Hour={is24Hour}
          onToggleAlarm={toggleAlarm}
          onDeleteAlarm={deleteAlarm}
          onAddAlarm={addAlarm}
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          is24Hour={is24Hour}
          photoTransition={photoTransition}
          photoIntervalSeconds={photoIntervalSeconds}
          isBackendConnected={isBackendConnected}
          mqttStatus={mqttStatus}
          onChange24Hour={setIs24Hour}
          onChangePhotoTransition={setPhotoTransition}
          onChangePhotoIntervalSeconds={setPhotoIntervalSeconds}
        />
      )}

      <ActiveOverlays
        activeDisplay={activeDisplay}
        fallbackTime={`${displayHours}:${minutes}`}
        is24Hour={is24Hour}
        onSnoozeAlarm={snoozeAlarm}
        onDismissAlarm={dismissAlarm}
        onDismissCommand={dismissCommand}
      />
    </div>
  )
}
