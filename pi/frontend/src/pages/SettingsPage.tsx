import { memo, useEffect, useState } from 'react'
import {
  Bug,
  CalendarHeart,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudSun,
  EyeOff,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageSquare,
  Monitor,
  Moon,
  Play,
  Power,
  RefreshCw,
  Server,
  Snowflake,
  Square,
  Tag,
  Timer,
  Trash2,
  Type,
  Volume2,
  Wifi,
} from 'lucide-react'
import { DropdownSelect } from '../components/DropdownSelect'
import { PageHeader } from '../components/PageHeader'
import { SegmentedControl, type SegmentedOption } from '../components/SegmentedControl'
import { VirtualKeyboard } from '../components/VirtualKeyboard'
import { ALARM_SOUND_OPTIONS, playAlarmAudio, stopAlarmAudio } from '../utils/audio'
import type {
  IdleBehavior,
  IdleTimeoutSeconds,
  MqttStatus,
  PhotoIntervalSeconds,
  PhotoTransition,
  SavedMessage,
  VolumeLevel,
} from '../types'
import './SettingsPage.css'

const CLOCK_FORMAT_OPTIONS: SegmentedOption<'12h' | '24h'>[] = [
  { value: '12h', label: '12-Hour' },
  { value: '24h', label: '24-Hour' },
]

const TRANSITION_OPTIONS: SegmentedOption<PhotoTransition>[] = [
  { value: 'fade', label: 'Fade' },
  { value: 'slide', label: 'Slide' },
  { value: 'zoom', label: 'Zoom' },
  { value: 'none', label: 'None' },
]

const INTERVAL_OPTIONS: SegmentedOption<PhotoIntervalSeconds>[] = [
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
  { value: 120, label: '2m' },
  { value: 300, label: '5m' },
]

const IDLE_TIMEOUT_OPTIONS: SegmentedOption<IdleTimeoutSeconds>[] = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
  { value: 120, label: '2m' },
  { value: 0, label: 'Never' },
]

const IDLE_BEHAVIOR_OPTIONS: SegmentedOption<IdleBehavior>[] = [
  { value: 'photo-only', label: 'Photo Only' },
  { value: 'clock-date', label: 'Clock + Date' },
]

const DEBUG_MODE_OPTIONS: SegmentedOption<'off' | 'on'>[] = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
]

const VOLUME_LEVELS: { value: VolumeLevel; label: string }[] = [
  { value: 0.25, label: '25%' },
  { value: 0.5, label: '50%' },
  { value: 0.75, label: '75%' },
  { value: 1, label: '100%' },
]

function VolumeMeterControl({
  value,
  onChange,
  ariaLabel,
}: {
  value: VolumeLevel
  onChange: (volume: VolumeLevel) => void
  ariaLabel: string
}) {
  return (
    <div className="volume-meter" role="group" aria-label={ariaLabel}>
      {VOLUME_LEVELS.map((step) => {
        const isActive = value >= step.value
        return (
          <button
            key={step.value}
            type="button"
            className={`volume-step ${isActive ? 'active' : ''}`}
            aria-label={`${ariaLabel} ${step.label}`}
            aria-pressed={value === step.value}
            onClick={() => onChange(step.value)}
          />
        )
      })}
    </div>
  )
}

interface WifiNetwork {
  ssid: string
  signal: number
  secured: boolean
  active: boolean
}

interface WifiStatusResponse {
  available: boolean
  connected_ssid: string | null
  ip_address: string | null
  networks: WifiNetwork[]
}

interface SettingsPageProps {
  is24Hour: boolean
  alarmSound: string
  alarmVolume: VolumeLevel
  otherSoundVolume: VolumeLevel
  photoTransition: PhotoTransition
  photoIntervalSeconds: PhotoIntervalSeconds
  idleTimeoutSeconds: IdleTimeoutSeconds
  idleBehavior: IdleBehavior
  debugMode: boolean
  christmasMode: boolean
  showPhotoTitle: boolean
  showPhotoLocation: boolean
  showPhotoMessage: boolean
  showWeatherPill: boolean
  showNextDatePill: boolean
  nightDimEnabled: boolean
  isBackendConnected: boolean
  mqttStatus: MqttStatus
  appVersion: string | null
  onChange24Hour: (is24Hour: boolean) => void
  onChangeAlarmSound: (sound: string) => void
  onChangeAlarmVolume: (volume: VolumeLevel) => void
  onChangeOtherSoundVolume: (volume: VolumeLevel) => void
  onChangePhotoTransition: (transition: PhotoTransition) => void
  onChangePhotoIntervalSeconds: (seconds: PhotoIntervalSeconds) => void
  onChangeIdleTimeoutSeconds: (seconds: IdleTimeoutSeconds) => void
  onChangeIdleBehavior: (behavior: IdleBehavior) => void
  onChangeDebugMode: (enabled: boolean) => void
  onChangeChristmasMode: (enabled: boolean) => void
  onChangeShowPhotoTitle: (enabled: boolean) => void
  onChangeShowPhotoLocation: (enabled: boolean) => void
  onChangeShowPhotoMessage: (enabled: boolean) => void
  onChangeShowWeatherPill: (enabled: boolean) => void
  onChangeShowNextDatePill: (enabled: boolean) => void
  onChangeNightDimEnabled: (enabled: boolean) => void
  onReplaySavedMessage: () => void
}

function getMqttStatusDisplay(mqttStatus: MqttStatus): {
  label: string
  dotClass: string
  detail: string
} {
  if (mqttStatus.connected || mqttStatus.status === 'connected') {
    return {
      label: 'AWS MQTT Connected',
      dotClass: 'online',
      detail: mqttStatus.endpoint
        ? `Connected to ${mqttStatus.endpoint}`
        : 'Subscribed for cloud commands',
    }
  }
  if (mqttStatus.status === 'connecting') {
    return {
      label: 'Connecting to AWS MQTT...',
      dotClass: 'pending',
      detail: mqttStatus.endpoint || 'Establishing TLS connection',
    }
  }
  if (mqttStatus.status === 'unconfigured') {
    return {
      label: 'AWS MQTT Not Configured',
      dotClass: 'pending',
      detail: 'Set AWS_MQTT_ENDPOINT on the Pi backend to connect',
    }
  }
  return {
    label: mqttStatus.status === 'error' ? 'AWS MQTT Error' : 'AWS MQTT Disconnected',
    dotClass: 'offline',
    detail:
      mqttStatus.last_error ||
      mqttStatus.endpoint ||
      'Waiting for cloud broker connection',
  }
}

export const SettingsPage = memo(function SettingsPage({
  is24Hour,
  alarmSound,
  alarmVolume,
  otherSoundVolume,
  photoTransition,
  photoIntervalSeconds,
  idleTimeoutSeconds,
  idleBehavior,
  debugMode,
  christmasMode,
  showPhotoTitle,
  showPhotoLocation,
  showPhotoMessage,
  showWeatherPill,
  showNextDatePill,
  nightDimEnabled,
  isBackendConnected,
  mqttStatus,
  appVersion,
  onChange24Hour,
  onChangeAlarmSound,
  onChangeAlarmVolume,
  onChangeOtherSoundVolume,
  onChangePhotoTransition,
  onChangePhotoIntervalSeconds,
  onChangeIdleTimeoutSeconds,
  onChangeIdleBehavior,
  onChangeDebugMode,
  onChangeChristmasMode,
  onChangeShowPhotoTitle,
  onChangeShowPhotoLocation,
  onChangeShowPhotoMessage,
  onChangeShowWeatherPill,
  onChangeShowNextDatePill,
  onChangeNightDimEnabled,
  onReplaySavedMessage,
}: SettingsPageProps) {
  const [isTestingSound, setIsTestingSound] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null)
  const [confirmReboot, setConfirmReboot] = useState(false)
  const [isRebooting, setIsRebooting] = useState(false)
  const [rebootFeedback, setRebootFeedback] = useState<string | null>(null)
  const [confirmShutdown, setConfirmShutdown] = useState(false)
  const [isShuttingDown, setIsShuttingDown] = useState(false)
  const [shutdownFeedback, setShutdownFeedback] = useState<string | null>(null)
  const [wifiStatus, setWifiStatus] = useState<WifiStatusResponse | null>(null)
  const [wifiPanelOpen, setWifiPanelOpen] = useState(false)
  const [isScanningWifi, setIsScanningWifi] = useState(false)
  const [isConnectingWifi, setIsConnectingWifi] = useState(false)
  const [wifiFeedback, setWifiFeedback] = useState<string | null>(null)
  const [selectedSsid, setSelectedSsid] = useState<string | null>(null)
  const [wifiPassword, setWifiPassword] = useState('')
  const [isPasswordKbOpen, setIsPasswordKbOpen] = useState(false)
  const [systemExpanded, setSystemExpanded] = useState(false)
  const [savedMessagesOpen, setSavedMessagesOpen] = useState(false)
  const [savedMessages, setSavedMessages] = useState<SavedMessage[]>([])
  const [loadingSavedMessages, setLoadingSavedMessages] = useState(false)
  const mqttDisplay = getMqttStatusDisplay(mqttStatus)

  useEffect(() => {
    return () => {
      stopAlarmAudio()
    }
  }, [])

  const fetchWifi = async (rescan = false) => {
    if (rescan) setIsScanningWifi(true)
    try {
      const res = await fetch(`/api/wifi${rescan ? '?rescan=true' : ''}`)
      if (res.ok) {
        const data: WifiStatusResponse = await res.json()
        setWifiStatus(data)
      }
    } catch {
      // Ignore network errors
    } finally {
      if (rescan) setIsScanningWifi(false)
    }
  }

  useEffect(() => {
    if (isBackendConnected) {
      fetchWifi(false)
    }
  }, [isBackendConnected])

  const connectToWifi = async (ssid: string, password?: string) => {
    setIsConnectingWifi(true)
    setWifiFeedback(`Connecting to ${ssid}...`)
    try {
      const res = await fetch('/api/wifi/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ssid, password }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok) {
        setWifiFeedback(`Connected to ${ssid}`)
        await fetchWifi(false)
      } else {
        setWifiFeedback(data?.detail || `Failed to connect to ${ssid}`)
      }
    } catch {
      setWifiFeedback('Could not reach backend to change Wi-Fi')
    } finally {
      setIsConnectingWifi(false)
    }
  }

  const handleSelectWifiNetwork = (network: WifiNetwork) => {
    if (isConnectingWifi) return
    if (!network.secured) {
      connectToWifi(network.ssid)
      return
    }
    setSelectedSsid(network.ssid)
    setWifiPassword('')
    setIsPasswordKbOpen(true)
  }

  const handlePasswordKbDone = () => {
    setIsPasswordKbOpen(false)
    if (selectedSsid && wifiPassword.length > 0) {
      connectToWifi(selectedSsid, wifiPassword)
    }
    setWifiPassword('')
  }

  const openSavedMessages = async () => {
    setSavedMessagesOpen(true)
    setLoadingSavedMessages(true)
    try {
      const res = await fetch('/api/messages/saved')
      if (res.ok) {
        const data: SavedMessage[] = await res.json()
        setSavedMessages(data)
      }
    } catch {
      // Ignore fetch errors
    } finally {
      setLoadingSavedMessages(false)
    }
  }

  const handleReplayMessage = async (id: string) => {
    try {
      const res = await fetch(`/api/messages/saved/${id}/replay`, { method: 'POST' })
      if (res.ok) {
        setSavedMessagesOpen(false)
        onReplaySavedMessage()
      }
    } catch {
      // Ignore replay errors
    }
  }

  const handleDeleteSavedMessage = async (id: string) => {
    try {
      const res = await fetch(`/api/messages/saved/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setSavedMessages((prev) => prev.filter((m) => m.id !== id))
      }
    } catch {
      // Ignore delete errors
    }
  }

  const handleToggleTestSound = () => {
    if (isTestingSound) {
      stopAlarmAudio()
      setIsTestingSound(false)
      return
    }
    setIsTestingSound(true)
    playAlarmAudio(alarmSound, {
      loop: false,
      volume: alarmVolume,
      onEnded: () => setIsTestingSound(false),
    })
  }

  const handleSelectSound = (nextSound: string) => {
    if (isTestingSound) {
      stopAlarmAudio()
      setIsTestingSound(false)
    }
    onChangeAlarmSound(nextSound)
  }

  const handleCheckUpdate = async () => {
    setIsUpdating(true)
    setUpdateFeedback('Checking for updates...')
    try {
      const res = await fetch('/api/update', { method: 'POST' })
      const data = await res.json().catch(() => null)
      if (res.ok) {
        setUpdateFeedback(data?.message || 'Update check started')
      } else {
        setUpdateFeedback(data?.detail || 'Failed to check for updates')
        setIsUpdating(false)
        return
      }
    } catch {
      setUpdateFeedback('Could not reach backend to check for updates')
      setIsUpdating(false)
      return
    }
    window.setTimeout(() => {
      setIsUpdating(false)
    }, 15000)
  }

  useEffect(() => {
    if (!confirmReboot) return
    const timer = window.setTimeout(() => setConfirmReboot(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmReboot])

  const handleRebootPi = async () => {
    if (!confirmReboot) {
      setConfirmReboot(true)
      return
    }
    setConfirmReboot(false)
    setIsRebooting(true)
    setRebootFeedback('Rebooting Raspberry Pi...')
    try {
      const res = await fetch('/api/reboot', { method: 'POST' })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setRebootFeedback(data?.detail || 'Failed to reboot Raspberry Pi')
        setIsRebooting(false)
      }
    } catch {
      setRebootFeedback('Could not reach backend to reboot')
      setIsRebooting(false)
    }
  }

  useEffect(() => {
    if (!confirmShutdown) return
    const timer = window.setTimeout(() => setConfirmShutdown(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmShutdown])

  const handleShutdownPi = async () => {
    if (!confirmShutdown) {
      setConfirmShutdown(true)
      return
    }
    setConfirmShutdown(false)
    setIsShuttingDown(true)
    setShutdownFeedback('Shutting down Raspberry Pi...')
    try {
      const res = await fetch('/api/shutdown', { method: 'POST' })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setShutdownFeedback(data?.detail || 'Failed to shut down Raspberry Pi')
        setIsShuttingDown(false)
      }
    } catch {
      setShutdownFeedback('Could not reach backend to shut down')
      setIsShuttingDown(false)
    }
  }

  return (
    <main className="subpage-container">
      <PageHeader
        title="Settings"
        subtitle="Display, picture frame, timeout, and system status"
      />

      <div className="settings-groups">
        <section className="page-card pixel-frame settings-group-card">
          <h2 className="settings-group-heading">Display</h2>
          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Clock size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Clock Format</span>
                <p className="setting-subtitle">Choose 12-hour or 24-hour time display</p>
              </div>
            </div>
            <SegmentedControl
              options={CLOCK_FORMAT_OPTIONS}
              value={is24Hour ? '24h' : '12h'}
              onChange={(val) => onChange24Hour(val === '24h')}
              ariaLabel="Clock Format"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Snowflake size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Christmas</span>
                <p className="setting-subtitle">Pixel snowfall and snow buildup on the clock</p>
              </div>
            </div>
            <SegmentedControl
              options={DEBUG_MODE_OPTIONS}
              value={christmasMode ? 'on' : 'off'}
              onChange={(val) => onChangeChristmasMode(val === 'on')}
              ariaLabel="Christmas Mode"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Volume2 size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Alarm Sound</span>
                <p className="setting-subtitle">Choose which sound plays when an alarm rings</p>
              </div>
            </div>
            <div className="setting-sound-controls">
              <DropdownSelect
                options={ALARM_SOUND_OPTIONS}
                value={alarmSound}
                onChange={handleSelectSound}
                ariaLabel="Alarm Sound"
              />
              <button
                type="button"
                className={`setting-test-btn ${isTestingSound ? 'playing' : ''}`}
                onClick={handleToggleTestSound}
                aria-label={isTestingSound ? 'Stop test sound' : 'Test alarm sound'}
              >
                {isTestingSound ? <Square size={18} /> : <Play size={18} />}
              </button>
            </div>
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Volume2 size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Alarm Volume</span>
                <p className="setting-subtitle">Volume level for ringing alarms</p>
              </div>
            </div>
            <VolumeMeterControl
              value={alarmVolume}
              onChange={onChangeAlarmVolume}
              ariaLabel="Alarm Volume"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Volume2 size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Other Sound Volume</span>
                <p className="setting-subtitle">Volume level for sounds that are not alarms</p>
              </div>
            </div>
            <VolumeMeterControl
              value={otherSoundVolume}
              onChange={onChangeOtherSoundVolume}
              ariaLabel="Other Sound Volume"
            />
          </div>
        </section>

        <section className="page-card pixel-frame settings-group-card">
          <h2 className="settings-group-heading">Picture Frame</h2>
          <div className="setting-row-inline">
            <div className="setting-label-group">
              <ImageIcon size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Photo Transition</span>
                <p className="setting-subtitle">Animation between picture-frame photos</p>
              </div>
            </div>
            <SegmentedControl
              options={TRANSITION_OPTIONS}
              value={photoTransition}
              onChange={onChangePhotoTransition}
              ariaLabel="Background Photo Transition"
              compact
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Timer size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Photo Timing</span>
                <p className="setting-subtitle">How long each background photo stays on screen</p>
              </div>
            </div>
            <SegmentedControl
              options={INTERVAL_OPTIONS}
              value={photoIntervalSeconds}
              onChange={onChangePhotoIntervalSeconds}
              ariaLabel="Background Photo Timing"
              compact
            />
          </div>
        </section>

        <section className="page-card pixel-frame settings-group-card">
          <h2 className="settings-group-heading">Screen Timeout</h2>
          <div className="setting-row-inline">
            <div className="setting-label-group">
              <EyeOff size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Timeout Delay</span>
                <p className="setting-subtitle">Hide controls after inactivity</p>
              </div>
            </div>
            <SegmentedControl
              options={IDLE_TIMEOUT_OPTIONS}
              value={idleTimeoutSeconds}
              onChange={onChangeIdleTimeoutSeconds}
              ariaLabel="Screen Timeout"
              compact
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Monitor size={28} className="setting-icon" />
              <div>
                <span className="setting-title">When Timed Out</span>
                <p className="setting-subtitle">What remains visible after timeout</p>
              </div>
            </div>
            <SegmentedControl
              options={IDLE_BEHAVIOR_OPTIONS}
              value={idleBehavior}
              onChange={onChangeIdleBehavior}
              ariaLabel="Idle Display Mode"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Moon size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Night Dimming</span>
                <p className="setting-subtitle">Dim screen 8h before next alarm (tap wakes 1m)</p>
              </div>
            </div>
            <SegmentedControl
              options={DEBUG_MODE_OPTIONS}
              value={nightDimEnabled ? 'on' : 'off'}
              onChange={(val) => onChangeNightDimEnabled(val === 'on')}
              ariaLabel="Night Dimming"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Heart size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Saved Messages</span>
                <p className="setting-subtitle">Replay hearted messages &amp; notes</p>
              </div>
            </div>
            <button
              type="button"
              className="setting-test-btn"
              onClick={openSavedMessages}
              disabled={!isBackendConnected}
            >
              <Heart size={18} />
              <span>Open</span>
            </button>
          </div>
        </section>

        <section className="page-card pixel-frame settings-group-card">
          <h2 className="settings-group-heading">Top Bar Pills</h2>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <Type size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Title</span>
                <p className="setting-subtitle">Show photo caption pill</p>
              </div>
            </div>
            <SegmentedControl
              options={DEBUG_MODE_OPTIONS}
              value={showPhotoTitle ? 'on' : 'off'}
              onChange={(val) => onChangeShowPhotoTitle(val === 'on')}
              ariaLabel="Show Title Pill"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <MapPin size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Location</span>
                <p className="setting-subtitle">Show photo location pill</p>
              </div>
            </div>
            <SegmentedControl
              options={DEBUG_MODE_OPTIONS}
              value={showPhotoLocation ? 'on' : 'off'}
              onChange={(val) => onChangeShowPhotoLocation(val === 'on')}
              ariaLabel="Show Location Pill"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <MessageSquare size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Message</span>
                <p className="setting-subtitle">Show photo message pill</p>
              </div>
            </div>
            <SegmentedControl
              options={DEBUG_MODE_OPTIONS}
              value={showPhotoMessage ? 'on' : 'off'}
              onChange={(val) => onChangeShowPhotoMessage(val === 'on')}
              ariaLabel="Show Message Pill"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <CloudSun size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Weather</span>
                <p className="setting-subtitle">Show current temperature &amp; weather</p>
              </div>
            </div>
            <SegmentedControl
              options={DEBUG_MODE_OPTIONS}
              value={showWeatherPill ? 'on' : 'off'}
              onChange={(val) => onChangeShowWeatherPill(val === 'on')}
              ariaLabel="Show Weather Pill"
            />
          </div>

          <div className="setting-row-inline">
            <div className="setting-label-group">
              <CalendarHeart size={28} className="setting-icon" />
              <div>
                <span className="setting-title">Next Date</span>
                <p className="setting-subtitle">Countdown to next visit</p>
              </div>
            </div>
            <SegmentedControl
              options={DEBUG_MODE_OPTIONS}
              value={showNextDatePill ? 'on' : 'off'}
              onChange={(val) => onChangeShowNextDatePill(val === 'on')}
              ariaLabel="Show Next Date Pill"
            />
          </div>
        </section>

        <section className="page-card pixel-frame settings-group-card">
          <button
            type="button"
            className="settings-group-toggle"
            aria-expanded={systemExpanded}
            onClick={() => setSystemExpanded((prev) => !prev)}
          >
            <h2 className="settings-group-heading">System &amp; Connections</h2>
            {systemExpanded ? <ChevronUp size={22} /> : <ChevronDown size={22} />}
          </button>

          {systemExpanded && (
            <>

              <div className="setting-row-inline">
                <div className="setting-label-group">
                  <Server size={28} className="setting-icon" />
                  <div>
                    <span className="setting-title">Pi Backend</span>
                    <p className="setting-subtitle">Local FastAPI alarm &amp; display service</p>
                  </div>
                </div>
                <div className="status-pill">
                  <span className={`status-dot ${isBackendConnected ? 'online' : 'offline'}`} />
                  <span>{isBackendConnected ? 'Pi Backend Connected' : 'Connecting to Pi...'}</span>
                </div>
              </div>

              <div className="setting-row-inline">
                <div className="setting-label-group">
                  <Cloud size={28} className="setting-icon" />
                  <div>
                    <span className="setting-title">AWS MQTT</span>
                    <p className="setting-subtitle">{mqttDisplay.detail}</p>
                  </div>
                </div>
                <div className="status-pill">
                  <span className={`status-dot ${mqttDisplay.dotClass}`} />
                  <span>{mqttDisplay.label}</span>
                </div>
              </div>

              <div className="setting-row-inline">
                <div className="setting-label-group">
                  <Wifi size={28} className="setting-icon" />
                  <div>
                    <span className="setting-title">Wi-Fi</span>
                    <p className="setting-subtitle">
                      {wifiFeedback ||
                        (wifiStatus?.connected_ssid
                          ? `${wifiStatus.connected_ssid}${wifiStatus.ip_address ? ` • ${wifiStatus.ip_address}` : ''}`
                          : wifiStatus?.available === false
                            ? 'Wi-Fi switching available on Raspberry Pi'
                            : 'Not connected')}
                    </p>
                  </div>
                </div>
                <div className="setting-sound-controls">
                  <button
                    type="button"
                    className="setting-test-btn"
                    onClick={() => {
                      const next = !wifiPanelOpen
                      setWifiPanelOpen(next)
                      if (next) fetchWifi(true)
                    }}
                    disabled={!isBackendConnected}
                  >
                    <Wifi size={18} />
                    <span>{wifiPanelOpen ? 'Hide' : 'Change Wi-Fi'}</span>
                  </button>
                </div>
              </div>

              {wifiPanelOpen && (
                <div className="wifi-panel">
                  <div className="wifi-panel-header">
                    <span className="setting-subtitle">
                      {wifiStatus?.available
                        ? 'Tap a network to connect'
                        : 'nmcli not detected (run on Raspberry Pi)'}
                    </span>
                    <button
                      type="button"
                      className="setting-test-btn"
                      onClick={() => fetchWifi(true)}
                      disabled={isScanningWifi || isConnectingWifi}
                    >
                      <RefreshCw size={16} />
                      <span>{isScanningWifi ? 'Scanning...' : 'Scan'}</span>
                    </button>
                  </div>
                  {wifiStatus?.available && wifiStatus.networks.length > 0 && (
                    <div className="wifi-network-list">
                      {wifiStatus.networks.map((net) => (
                        <button
                          key={net.ssid}
                          type="button"
                          className={`wifi-network-item ${net.active ? 'active' : ''}`}
                          onClick={() => handleSelectWifiNetwork(net)}
                          disabled={isConnectingWifi}
                        >
                          <span className="wifi-network-name">
                            {net.ssid}
                            {net.active ? ' (Connected)' : ''}
                          </span>
                          <span className="wifi-network-meta">
                            {net.secured && <Lock size={14} />}
                            <span>{net.signal}%</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="setting-row-inline">
                <div className="setting-label-group">
                  <Tag size={28} className="setting-icon" />
                  <div>
                    <span className="setting-title">App Version</span>
                    <p className="setting-subtitle">
                      {updateFeedback || 'Installed release version'}
                    </p>
                  </div>
                </div>
                <div className="setting-sound-controls">
                  <div className="status-pill">
                    <span>{appVersion ?? 'Unknown'}</span>
                  </div>
                  <button
                    type="button"
                    className="setting-test-btn"
                    onClick={handleCheckUpdate}
                    disabled={isUpdating || !isBackendConnected}
                  >
                    <RefreshCw size={18} />
                    <span>{isUpdating ? 'Checking...' : 'Check Update'}</span>
                  </button>
                </div>
              </div>

              <div className="setting-row-inline">
                <div className="setting-label-group">
                  <Power size={28} className="setting-icon" />
                  <div>
                    <span className="setting-title">Restart Pi</span>
                    <p className="setting-subtitle">
                      {rebootFeedback || 'Reboot the Raspberry Pi'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className={`setting-test-btn ${confirmReboot ? 'playing' : ''}`}
                  onClick={handleRebootPi}
                  disabled={isRebooting || !isBackendConnected}
                >
                  <Power size={18} />
                  <span>
                    {isRebooting
                      ? 'Rebooting...'
                      : confirmReboot
                        ? 'Confirm Restart'
                        : 'Restart Pi'}
                  </span>
                </button>
              </div>

              <div className="setting-row-inline">
                <div className="setting-label-group">
                  <Power size={28} className="setting-icon" />
                  <div>
                    <span className="setting-title">Shutdown Pi</span>
                    <p className="setting-subtitle">
                      {shutdownFeedback || 'Safely power off before unplugging'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className={`setting-test-btn ${confirmShutdown ? 'playing' : ''}`}
                  onClick={handleShutdownPi}
                  disabled={isShuttingDown || isRebooting || !isBackendConnected}
                >
                  <Power size={18} />
                  <span>
                    {isShuttingDown
                      ? 'Shutting down...'
                      : confirmShutdown
                        ? 'Confirm Shutdown'
                        : 'Shutdown Pi'}
                  </span>
                </button>
              </div>

              <div className="setting-row-inline">
                <div className="setting-label-group">
                  <Bug size={28} className="setting-icon" />
                  <div>
                    <span className="setting-title">Debug Mode</span>
                    <p className="setting-subtitle">Show Debug area button on the main page</p>
                  </div>
                </div>
                <SegmentedControl
                  options={DEBUG_MODE_OPTIONS}
                  value={debugMode ? 'on' : 'off'}
                  onChange={(val) => onChangeDebugMode(val === 'on')}
                  ariaLabel="Debug Mode"
                />
              </div>
            </>
          )}
        </section>
      </div>

      <VirtualKeyboard
        isOpen={isPasswordKbOpen}
        value={wifiPassword}
        label={selectedSsid ? `Password for ${selectedSsid}` : 'Wi-Fi Password'}
        maxLength={63}
        onChange={setWifiPassword}
        onClose={handlePasswordKbDone}
      />

      {savedMessagesOpen && (
        <div className="overlay-container" role="dialog" aria-modal="true" aria-label="Saved Messages">
          <div
            className="page-card pixel-frame"
            style={{
              width: '92%',
              maxWidth: '580px',
              maxHeight: '80vh',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              padding: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <h2 className="settings-group-heading" style={{ margin: 0 }}>
                Saved Messages
              </h2>
              <button
                type="button"
                className="setting-test-btn"
                onClick={() => setSavedMessagesOpen(false)}
              >
                <span>Close</span>
              </button>
            </div>

            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {loadingSavedMessages ? (
                <p className="setting-subtitle">Loading saved messages...</p>
              ) : savedMessages.length === 0 ? (
                <p className="setting-subtitle">No hearted messages yet. Tap Heart on a message to save it!</p>
              ) : (
                savedMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="wifi-network-item"
                    style={{ alignItems: 'center', gap: '12px' }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                        From {msg.sender || 'Server'}
                      </div>
                      <div style={{ opacity: 0.85, wordBreak: 'break-word' }}>
                        {msg.text || (msg.media_url ? 'Media message' : 'Message')}
                      </div>
                    </div>
                    <div className="setting-sound-controls">
                      <button
                        type="button"
                        className="setting-test-btn"
                        onClick={() => handleReplayMessage(msg.id)}
                      >
                        <Play size={16} />
                        <span>Replay</span>
                      </button>
                      <button
                        type="button"
                        className="setting-test-btn playing"
                        onClick={() => handleDeleteSavedMessage(msg.id)}
                        aria-label="Delete saved message"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  )
})
