import { useEffect, useState, useMemo, useRef } from 'react'
import { Bug, Heart } from 'lucide-react'
import backAndFramePixelArt from './assets/pixelart_exports/back_and_frame.png'
import cogAndFramePixelArt from './assets/pixelart_exports/cog_and_frame.png'
import { ActiveOverlays } from './components/ActiveOverlays'
import { PixelSnowfall } from './components/PixelSnowfall'
import { AlarmsPage } from './pages/AlarmsPage'
import { DebugPage } from './pages/DebugPage'
import { DEFAULT_REUNION_DATES, PictureFramePage } from './pages/PictureFramePage'
import { SavedMessagesPage } from './pages/SavedMessagesPage'
import { SettingsPage } from './pages/SettingsPage'
import type {
  ActiveDisplayState,
  ActiveTimer,
  Alarm,
  BackgroundPhoto,
  IdleBehavior,
  IdleTimeoutSeconds,
  MqttStatus,
  PhotoIntervalSeconds,
  PhotoTransition,
  SoundCommand,
  StatusResponse,
  VolumeLevel,
  WeatherInfo,
} from './types'
import {
  ALARM_SOUNDS,
  DEFAULT_ALARM_SOUND,
  RANDOM_ALARM_SOUND,
  playAlarmAudio,
  playRemoteSound,
  setAlarmAudioVolume,
  setRemoteSoundVolume,
  stopAlarmAudio,
} from './utils/audio'
import { getMinutesUntilNextAlarm, getNextUpcomingAlarm, readStoredBoolean } from './utils/time'
import './App.css'

type PageView = 'home' | 'alarms' | 'settings' | 'saved-messages' | 'debug'

const DEFAULT_MQTT_STATUS: MqttStatus = {
  connected: false,
  status: 'disconnected',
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
    if (raw === 30 || raw === 60 || raw === 120 || raw === 300) {
      return raw
    }
    return 30
  } catch {
    return 30
  }
}

function readStoredIdleTimeoutSeconds(): IdleTimeoutSeconds {
  try {
    const raw = localStorage.getItem('alarmClock.idleTimeoutSeconds')
    if (raw === null) return 30
    const parsed = Number(raw)
    if (parsed === 0 || parsed === 15 || parsed === 30 || parsed === 60 || parsed === 120) {
      return parsed
    }
    return 30
  } catch {
    return 30
  }
}

function readStoredIdleBehavior(): IdleBehavior {
  try {
    const raw = localStorage.getItem('alarmClock.idleBehavior')
    return raw === 'clock-date' ? 'clock-date' : 'photo-only'
  } catch {
    return 'photo-only'
  }
}

function readStoredAlarmSound(): string {
  try {
    const raw = localStorage.getItem('alarmClock.alarmSound')
    if (raw && (raw === RANDOM_ALARM_SOUND || raw in ALARM_SOUNDS)) {
      return raw
    }
    return DEFAULT_ALARM_SOUND
  } catch {
    return DEFAULT_ALARM_SOUND
  }
}

function readStoredVolumeLevel(key: string): VolumeLevel {
  try {
    const raw = Number(localStorage.getItem(key))
    if (raw === 0.25 || raw === 0.5 || raw === 0.75 || raw === 1) {
      return raw
    }
    return 1
  } catch {
    return 1
  }
}

export default function App() {
  const [currentTime, setCurrentTime] = useState(new Date())
  const [alarms, setAlarms] = useState<Alarm[]>([])
  const [photos, setPhotos] = useState<BackgroundPhoto[]>([])
  const [activeDisplay, setActiveDisplay] = useState<ActiveDisplayState>({ type: 'clock' })
  const [isBackendConnected, setIsBackendConnected] = useState(false)
  const [mqttStatus, setMqttStatus] = useState<MqttStatus>(DEFAULT_MQTT_STATUS)
  const [appVersion, setAppVersion] = useState<string | null>(null)
  const [weather, setWeather] = useState<WeatherInfo | null>(null)
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null)
  const [reunionDates, setReunionDates] = useState<string[]>(DEFAULT_REUNION_DATES)
  const [nightAwakeUntil, setNightAwakeUntil] = useState<number>(0)
  const [debugForceNightMode, setDebugForceNightMode] = useState(false)

  const [activePage, setActivePage] = useState<PageView>('home')
  const [isIdle, setIsIdle] = useState(false)

  // Persisted settings
  const [is24Hour, setIs24Hour] = useState(() => readStoredBoolean('alarmClock.is24Hour', false))
  const [debugMode, setDebugMode] = useState(() => readStoredBoolean('alarmClock.debugMode', false))
  const [christmasMode, setChristmasMode] = useState(() =>
    readStoredBoolean('alarmClock.christmasMode', false)
  )
  const [showPhotoTitle, setShowPhotoTitle] = useState(() =>
    readStoredBoolean('alarmClock.showPhotoTitle', true)
  )
  const [showPhotoLocation, setShowPhotoLocation] = useState(() =>
    readStoredBoolean('alarmClock.showPhotoLocation', true)
  )
  const [showPhotoMessage, setShowPhotoMessage] = useState(() =>
    readStoredBoolean('alarmClock.showPhotoMessage', true)
  )
  const [showWeatherPill, setShowWeatherPill] = useState(() =>
    readStoredBoolean('alarmClock.showWeatherPill', true)
  )
  const [showNextDatePill, setShowNextDatePill] = useState(() =>
    readStoredBoolean('alarmClock.showNextDatePill', true)
  )
  const [nightDimEnabled, setNightDimEnabled] = useState(() =>
    readStoredBoolean('alarmClock.nightDimEnabled', true)
  )
  const [photoTransition, setPhotoTransition] = useState<PhotoTransition>(() =>
    readStoredPhotoTransition()
  )
  const [photoIntervalSeconds, setPhotoIntervalSeconds] = useState<PhotoIntervalSeconds>(() =>
    readStoredPhotoIntervalSeconds()
  )
  const [idleTimeoutSeconds, setIdleTimeoutSeconds] = useState<IdleTimeoutSeconds>(() =>
    readStoredIdleTimeoutSeconds()
  )
  const [idleBehavior, setIdleBehavior] = useState<IdleBehavior>(() => readStoredIdleBehavior())
  const [alarmSound, setAlarmSound] = useState<string>(() => readStoredAlarmSound())
  const [alarmVolume, setAlarmVolume] = useState<VolumeLevel>(() =>
    readStoredVolumeLevel('alarmClock.alarmVolume')
  )
  const [otherSoundVolume, setOtherSoundVolume] = useState<VolumeLevel>(() =>
    readStoredVolumeLevel('alarmClock.otherSoundVolume')
  )

  const otherSoundVolumeRef = useRef(otherSoundVolume)
  const lastPlayedSoundIdRef = useRef<string | null>(null)
  const initialVersionRef = useRef<string | null>(null)
  const settingsHydratedRef = useRef(false)

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.is24Hour', String(is24Hour))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [is24Hour])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.debugMode', String(debugMode))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [debugMode])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.christmasMode', String(christmasMode))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [christmasMode])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.showPhotoTitle', String(showPhotoTitle))
      localStorage.setItem('alarmClock.showPhotoLocation', String(showPhotoLocation))
      localStorage.setItem('alarmClock.showPhotoMessage', String(showPhotoMessage))
      localStorage.setItem('alarmClock.showWeatherPill', String(showWeatherPill))
      localStorage.setItem('alarmClock.showNextDatePill', String(showNextDatePill))
      localStorage.setItem('alarmClock.nightDimEnabled', String(nightDimEnabled))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [
    showPhotoTitle,
    showPhotoLocation,
    showPhotoMessage,
    showWeatherPill,
    showNextDatePill,
    nightDimEnabled,
  ])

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

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.idleTimeoutSeconds', String(idleTimeoutSeconds))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [idleTimeoutSeconds])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.idleBehavior', idleBehavior)
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [idleBehavior])

  useEffect(() => {
    try {
      localStorage.setItem('alarmClock.alarmSound', alarmSound)
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [alarmSound])

  useEffect(() => {
    setAlarmAudioVolume(alarmVolume)
    try {
      localStorage.setItem('alarmClock.alarmVolume', String(alarmVolume))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [alarmVolume])

  useEffect(() => {
    otherSoundVolumeRef.current = otherSoundVolume
    setRemoteSoundVolume(otherSoundVolume)
    try {
      localStorage.setItem('alarmClock.otherSoundVolume', String(otherSoundVolume))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [otherSoundVolume])

  // Hydrate settings from SQLite on mount
  useEffect(() => {
    const loadPersistedSettings = async () => {
      try {
        const res = await fetch('/api/settings')
        if (!res.ok) return
        const saved = (await res.json()) as Record<string, unknown>
        if (Object.keys(saved).length === 0) {
          await fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              is24Hour,
              debugMode,
              christmasMode,
              photoTransition,
              photoIntervalSeconds,
              idleTimeoutSeconds,
              idleBehavior,
              alarmSound,
              alarmVolume,
              otherSoundVolume,
              showPhotoTitle,
              showPhotoLocation,
              showPhotoMessage,
              showWeatherPill,
              showNextDatePill,
              nightDimEnabled,
              reunionDates,
            }),
          }).catch(() => {})
        } else {
          if (typeof saved.is24Hour === 'boolean') setIs24Hour(saved.is24Hour)
          if (typeof saved.debugMode === 'boolean') setDebugMode(saved.debugMode)
          if (typeof saved.christmasMode === 'boolean') setChristmasMode(saved.christmasMode)
          if (typeof saved.showPhotoTitle === 'boolean') setShowPhotoTitle(saved.showPhotoTitle)
          if (typeof saved.showPhotoLocation === 'boolean') setShowPhotoLocation(saved.showPhotoLocation)
          if (typeof saved.showPhotoMessage === 'boolean') setShowPhotoMessage(saved.showPhotoMessage)
          if (typeof saved.showWeatherPill === 'boolean') setShowWeatherPill(saved.showWeatherPill)
          if (typeof saved.showNextDatePill === 'boolean') setShowNextDatePill(saved.showNextDatePill)
          if (typeof saved.nightDimEnabled === 'boolean') setNightDimEnabled(saved.nightDimEnabled)
          if (Array.isArray(saved.reunionDates)) {
            setReunionDates(saved.reunionDates.filter((d): d is string => typeof d === 'string'))
          }
          if (
            saved.photoTransition === 'fade' ||
            saved.photoTransition === 'slide' ||
            saved.photoTransition === 'zoom' ||
            saved.photoTransition === 'none'
          ) {
            setPhotoTransition(saved.photoTransition)
          }
          if (
            saved.photoIntervalSeconds === 30 ||
            saved.photoIntervalSeconds === 60 ||
            saved.photoIntervalSeconds === 120 ||
            saved.photoIntervalSeconds === 300
          ) {
            setPhotoIntervalSeconds(saved.photoIntervalSeconds)
          }
          if (
            saved.idleTimeoutSeconds === 0 ||
            saved.idleTimeoutSeconds === 15 ||
            saved.idleTimeoutSeconds === 30 ||
            saved.idleTimeoutSeconds === 60 ||
            saved.idleTimeoutSeconds === 120
          ) {
            setIdleTimeoutSeconds(saved.idleTimeoutSeconds)
          }
          if (saved.idleBehavior === 'photo-only' || saved.idleBehavior === 'clock-date') {
            setIdleBehavior(saved.idleBehavior)
          }
          if (
            typeof saved.alarmSound === 'string' &&
            (saved.alarmSound === RANDOM_ALARM_SOUND || saved.alarmSound in ALARM_SOUNDS)
          ) {
            setAlarmSound(saved.alarmSound)
          }
          if (
            saved.alarmVolume === 0.25 ||
            saved.alarmVolume === 0.5 ||
            saved.alarmVolume === 0.75 ||
            saved.alarmVolume === 1
          ) {
            setAlarmVolume(saved.alarmVolume)
          }
          if (
            saved.otherSoundVolume === 0.25 ||
            saved.otherSoundVolume === 0.5 ||
            saved.otherSoundVolume === 0.75 ||
            saved.otherSoundVolume === 1
          ) {
            setOtherSoundVolume(saved.otherSoundVolume)
          }
        }
      } catch {
        // Ignore network errors; localStorage remains active
      } finally {
        settingsHydratedRef.current = true
      }
    }
    loadPersistedSettings()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Persist settings changes to SQLite
  useEffect(() => {
    if (!settingsHydratedRef.current) return
    fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        is24Hour,
        debugMode,
        christmasMode,
        photoTransition,
        photoIntervalSeconds,
        idleTimeoutSeconds,
        idleBehavior,
        alarmSound,
        alarmVolume,
        otherSoundVolume,
        showPhotoTitle,
        showPhotoLocation,
        showPhotoMessage,
        showWeatherPill,
        showNextDatePill,
        nightDimEnabled,
      }),
    }).catch(() => {})
  }, [
    is24Hour,
    debugMode,
    christmasMode,
    photoTransition,
    photoIntervalSeconds,
    idleTimeoutSeconds,
    idleBehavior,
    alarmSound,
    alarmVolume,
    otherSoundVolume,
    showPhotoTitle,
    showPhotoLocation,
    showPhotoMessage,
    showWeatherPill,
    showNextDatePill,
    nightDimEnabled,
  ])

  // Fetch weather periodically
  useEffect(() => {
    const fetchWeather = async () => {
      try {
        const res = await fetch('/api/weather')
        if (res.ok) {
          const data: WeatherInfo = await res.json()
          setWeather(data)
        }
      } catch {
        // Ignore weather fetch failures
      }
    }
    fetchWeather()
    const weatherInterval = setInterval(fetchWeather, 15 * 60 * 1000)
    return () => clearInterval(weatherInterval)
  }, [])

  const triggerRemoteSound = (sound: SoundCommand) => {
    const soundId = sound.id || sound.url
    if (lastPlayedSoundIdRef.current === soundId) return
    lastPlayedSoundIdRef.current = soundId
    playRemoteSound(sound.url, { volume: otherSoundVolumeRef.current })
    fetch('/api/commands/sound/clear', { method: 'POST' }).catch(() => { })
  }

  // Local live clock ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  // Inactivity timer: hide overlay UI on the home screen after idleTimeoutSeconds (0 = never)
  useEffect(() => {
    if (activePage !== 'home' || activeDisplay.type !== 'clock' || idleTimeoutSeconds === 0) {
      setIsIdle(false)
      return
    }

    const timeoutMs = idleTimeoutSeconds * 1000
    let timeoutId = window.setTimeout(() => setIsIdle(true), timeoutMs)

    const resetTimer = () => {
      setIsIdle(false)
      window.clearTimeout(timeoutId)
      timeoutId = window.setTimeout(() => setIsIdle(true), timeoutMs)
    }

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'touchstart', 'mousemove', 'keydown']
    for (const evt of events) {
      window.addEventListener(evt, resetTimer, { passive: true })
    }

    return () => {
      window.clearTimeout(timeoutId)
      for (const evt of events) {
        window.removeEventListener(evt, resetTimer)
      }
    }
  }, [activePage, activeDisplay.type, idleTimeoutSeconds])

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
          if (data.version) {
            if (initialVersionRef.current === null) {
              initialVersionRef.current = data.version
            } else if (initialVersionRef.current !== data.version) {
              window.location.reload()
              return
            }
            setAppVersion(data.version)
          }
          if (data.mqtt) {
            setMqttStatus(data.mqtt)
          }
          setActiveTimer(data.active_timer ?? null)
          if (Array.isArray(data.reunion_dates)) {
            setReunionDates(data.reunion_dates)
          }
          if (data.active_sound?.url) {
            triggerRemoteSound(data.active_sound)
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

  // Play / stop alarm audio when the active display enters or leaves alarm state
  useEffect(() => {
    if (activeDisplay.type === 'alarm') {
      playAlarmAudio(alarmSound, { volume: alarmVolume, rampSeconds: 15 })
    } else {
      stopAlarmAudio()
    }
    return () => stopAlarmAudio()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDisplay.type, alarmSound])

  // Night dimming: wake for 1 minute on any touch/pointer interaction
  useEffect(() => {
    if (!nightDimEnabled && !debugForceNightMode) return
    const wakeScreen = () => setNightAwakeUntil(Date.now() + 60_000)
    window.addEventListener('pointerdown', wakeScreen, { passive: true })
    return () => window.removeEventListener('pointerdown', wakeScreen)
  }, [nightDimEnabled, debugForceNightMode])

  const handleToggleDebugNightMode = () => {
    setDebugForceNightMode((prev) => {
      const next = !prev
      if (next) {
        window.requestAnimationFrame(() => setNightAwakeUntil(0))
      }
      return next
    })
  }

  const navigateWithPress = (target: PageView) => {
    // Let Chromium paint the button's :active press animation before mounting the next page
    window.requestAnimationFrame(() => {
      window.setTimeout(() => setActivePage(target), 65)
    })
  }

  const startTimer = async (minutes: number) => {
    try {
      const res = await fetch('/api/timers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ minutes, label: 'Nap Timer' }),
      })
      if (res.ok) {
        const timer: ActiveTimer = await res.json()
        setActiveTimer(timer)
      }
    } catch (err) {
      console.error(err)
    }
  }

  const cancelTimer = async () => {
    try {
      await fetch('/api/timers/active', { method: 'DELETE' })
      setActiveTimer(null)
    } catch (err) {
      console.error(err)
    }
  }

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

  const skipNextAlarm = async (id: string) => {
    try {
      const res = await fetch(`/api/alarms/${id}/skip-next`, { method: 'POST' })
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

  const addAlarm = async (alarm: {
    time: string
    label: string
    days: string[]
    bed_shaker: boolean
    require_puzzle: boolean
  }) => {
    try {
      const res = await fetch('/api/alarms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          time: alarm.time,
          label: alarm.label,
          days: alarm.days,
          enabled: true,
          bed_shaker: alarm.bed_shaker,
          require_puzzle: alarm.require_puzzle,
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

  const updateAlarmOptions = async (
    id: string,
    updates: { bed_shaker?: boolean; require_puzzle?: boolean }
  ) => {
    try {
      const res = await fetch(`/api/alarms/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      })
      if (res.ok) {
        const updated = await res.json()
        setAlarms((prev) => prev.map((a) => (a.id === id ? updated : a)))
      }
    } catch (err) {
      console.error(err)
    }
  }

  const dismissAlarm = async () => {
    const res = await fetch('/api/alarms/active/dismiss', { method: 'POST' })
    setActiveDisplay({ type: 'clock' })
    if (res.ok) {
      const data = await res.json().catch(() => null)
      if (data?.triggered_sound?.url) {
        triggerRemoteSound(data.triggered_sound)
      }
    }
    fetchAlarms()
  }

  const snoozeAlarm = async () => {
    await fetch('/api/alarms/active/snooze?minutes=9', { method: 'POST' })
    setActiveDisplay({ type: 'clock' })
    fetchAlarms()
  }

  const dismissCommand = async () => {
    const res = await fetch('/api/commands/dismiss', { method: 'POST' })
    setActiveDisplay({ type: 'clock' })
    if (res.ok) {
      const data = await res.json().catch(() => null)
      if (data?.triggered_sound?.url) {
        triggerRemoteSound(data.triggered_sound)
      }
    }
  }

  const triggerDebugAlarm = async (options: {
    bed_shaker: boolean
    require_puzzle: boolean
  }) => {
    const params = new URLSearchParams({
      bed_shaker: String(options.bed_shaker),
      require_puzzle: String(options.require_puzzle),
    })
    const res = await fetch(`/api/alarms/active/trigger?${params.toString()}`, {
      method: 'POST',
    })
    if (res.ok) {
      const data = await res.json()
      if (data.alarm) {
        setActiveDisplay({ type: 'alarm', alarm: data.alarm })
      }
    }
  }

  const enabledAlarmsCount = useMemo(
    () => alarms.filter((a) => a.enabled).length,
    [alarms]
  )

  const currentMinuteKey = `${currentTime.getDay()}-${currentTime.getHours()}-${currentTime.getMinutes()}`

  const nextAlarm = useMemo(
    () => getNextUpcomingAlarm(alarms, currentTime),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alarms, currentMinuteKey]
  )

  const hoursRaw = currentTime.getHours()
  const minutes = String(currentTime.getMinutes()).padStart(2, '0')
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

  const hideHomeChrome = isIdle && activePage === 'home' && activeDisplay.type === 'clock'
  const minutesUntilNextAlarm = getMinutesUntilNextAlarm(alarms, currentTime)
  const inNightWindow =
    debugForceNightMode ||
    (nightDimEnabled &&
      minutesUntilNextAlarm !== null &&
      minutesUntilNextAlarm > 0 &&
      minutesUntilNextAlarm <= 8 * 60)
  const isNightDimmed =
    inNightWindow &&
    activeDisplay.type !== 'alarm' &&
    currentTime.getTime() >= nightAwakeUntil

  return (
    <div
      className="clock-container"
      onDragStart={(e) => e.preventDefault()}
    >
      <header className={`top-bar ${hideHomeChrome ? 'top-bar-hidden' : ''}`}>
        <div className="top-bar-left">
          {activePage !== 'home' ? (
            <button
              type="button"
              className="touch-btn touch-btn-secondary touch-btn-icon-only touch-btn-pixel-frame"
              onClick={() =>
                navigateWithPress(activePage === 'saved-messages' ? 'settings' : 'home')
              }
              aria-label="Back"
              title="Back"
            >
              <img
                src={backAndFramePixelArt}
                alt=""
                className="pixel-art-icon pixel-art-icon-btn"
                width={64}
                height={64}
              />
            </button>
          ) : (
            debugMode && (
              <button
                type="button"
                className="touch-btn touch-btn-secondary pixel-frame-sm"
                onClick={() => navigateWithPress('debug')}
                aria-label="Open Debug Area"
              >
                <Bug size={24} />
                <span>Debug</span>
              </button>
            )
          )}
        </div>

        <div className="nav-actions">
          {activePage === 'settings' && (
            <button
              type="button"
              className="touch-btn touch-btn-secondary pixel-frame-sm"
              onClick={() => navigateWithPress('saved-messages')}
              aria-label="Open Saved Messages"
            >
              <Heart size={20} />
              <span>Saved</span>
            </button>
          )}
          {activePage !== 'settings' &&
            activePage !== 'saved-messages' &&
            activePage !== 'alarms' && (
            <button
              type="button"
              className="touch-btn touch-btn-secondary touch-btn-icon-only touch-btn-pixel-frame"
              onClick={() => navigateWithPress('settings')}
              aria-label="Open Settings"
              title="Settings"
            >
              <img
                src={cogAndFramePixelArt}
                alt=""
                className="pixel-art-icon pixel-art-icon-btn"
                width={64}
                height={64}
              />
            </button>
          )}
        </div>
      </header>

      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          display: 'flex',
          flexDirection: 'column',
          visibility: activePage === 'home' ? 'visible' : 'hidden',
          pointerEvents: activePage === 'home' ? 'auto' : 'none',
        }}
        aria-hidden={activePage !== 'home'}
      >
        <PictureFramePage
          photos={photos}
          photoTransition={photoTransition}
          photoIntervalSeconds={photoIntervalSeconds}
          isIdle={hideHomeChrome}
          idleBehavior={idleBehavior}
          displayHours={displayHours}
          minutes={minutes}
          ampm={ampm}
          dateString={dateString}
          is24Hour={is24Hour}
          nextAlarm={nextAlarm}
          weather={weather}
          activeTimer={activeTimer}
          now={currentTime}
          reunionDates={reunionDates}
          showPhotoTitle={showPhotoTitle}
          showPhotoLocation={showPhotoLocation}
          showPhotoMessage={showPhotoMessage}
          showWeatherPill={showWeatherPill}
          showNextDatePill={showNextDatePill}
          onOpenAlarms={() => navigateWithPress('alarms')}
        />
        <PixelSnowfall
          active={
            christmasMode &&
            activePage === 'home' &&
            !(hideHomeChrome && idleBehavior === 'photo-only')
          }
          showGround={!hideHomeChrome}
        />
      </div>

      {activePage === 'alarms' && (
        <AlarmsPage
          alarms={alarms}
          enabledAlarmsCount={enabledAlarmsCount}
          is24Hour={is24Hour}
          activeTimer={activeTimer}
          now={currentTime}
          onStartTimer={startTimer}
          onCancelTimer={cancelTimer}
          onToggleAlarm={toggleAlarm}
          onSkipNextAlarm={skipNextAlarm}
          onUpdateAlarmOptions={updateAlarmOptions}
          onDeleteAlarm={deleteAlarm}
          onAddAlarm={addAlarm}
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          is24Hour={is24Hour}
          alarmSound={alarmSound}
          alarmVolume={alarmVolume}
          otherSoundVolume={otherSoundVolume}
          photoTransition={photoTransition}
          photoIntervalSeconds={photoIntervalSeconds}
          idleTimeoutSeconds={idleTimeoutSeconds}
          idleBehavior={idleBehavior}
          debugMode={debugMode}
          christmasMode={christmasMode}
          showPhotoTitle={showPhotoTitle}
          showPhotoLocation={showPhotoLocation}
          showPhotoMessage={showPhotoMessage}
          showWeatherPill={showWeatherPill}
          showNextDatePill={showNextDatePill}
          nightDimEnabled={nightDimEnabled}
          isBackendConnected={isBackendConnected}
          mqttStatus={mqttStatus}
          appVersion={appVersion}
          onChange24Hour={setIs24Hour}
          onChangeAlarmSound={setAlarmSound}
          onChangeAlarmVolume={setAlarmVolume}
          onChangeOtherSoundVolume={setOtherSoundVolume}
          onChangePhotoTransition={setPhotoTransition}
          onChangePhotoIntervalSeconds={setPhotoIntervalSeconds}
          onChangeIdleTimeoutSeconds={setIdleTimeoutSeconds}
          onChangeIdleBehavior={setIdleBehavior}
          onChangeDebugMode={setDebugMode}
          onChangeChristmasMode={setChristmasMode}
          onChangeShowPhotoTitle={setShowPhotoTitle}
          onChangeShowPhotoLocation={setShowPhotoLocation}
          onChangeShowPhotoMessage={setShowPhotoMessage}
          onChangeShowWeatherPill={setShowWeatherPill}
          onChangeShowNextDatePill={setShowNextDatePill}
          onChangeNightDimEnabled={setNightDimEnabled}
        />
      )}

      {activePage === 'saved-messages' && (
        <SavedMessagesPage onReplaySavedMessage={() => setActivePage('home')} />
      )}

      {activePage === 'debug' && (
        <DebugPage
          onTriggerAlarm={triggerDebugAlarm}
          debugNightMode={debugForceNightMode}
          onToggleDebugNightMode={handleToggleDebugNightMode}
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

      {isNightDimmed && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: '#000000',
            pointerEvents: 'auto',
            zIndex: 55,
          }}
        />
      )}
    </div>
  )
}
