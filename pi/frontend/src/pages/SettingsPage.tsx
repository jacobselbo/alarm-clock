import { Bug, Clock, Cloud, EyeOff, Image as ImageIcon, Monitor, Server, Settings, Timer } from 'lucide-react'
import type {
  IdleBehavior,
  IdleTimeoutSeconds,
  MqttStatus,
  PhotoIntervalSeconds,
  PhotoTransition,
} from '../types'
import './SettingsPage.css'

const TRANSITION_OPTIONS: { value: PhotoTransition; label: string }[] = [
  { value: 'fade', label: 'Fade' },
  { value: 'slide', label: 'Slide' },
  { value: 'zoom', label: 'Zoom' },
  { value: 'none', label: 'None' },
]

const INTERVAL_OPTIONS: { value: PhotoIntervalSeconds; label: string }[] = [
  { value: 10, label: '10s' },
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
]

const IDLE_TIMEOUT_OPTIONS: { value: IdleTimeoutSeconds; label: string }[] = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
  { value: 120, label: '2m' },
  { value: 0, label: 'Never' },
]

const IDLE_BEHAVIOR_OPTIONS: { value: IdleBehavior; label: string }[] = [
  { value: 'photo-only', label: 'Photo Only' },
  { value: 'clock-date', label: 'Clock + Date' },
]

interface SettingsPageProps {
  is24Hour: boolean
  photoTransition: PhotoTransition
  photoIntervalSeconds: PhotoIntervalSeconds
  idleTimeoutSeconds: IdleTimeoutSeconds
  idleBehavior: IdleBehavior
  debugMode: boolean
  isBackendConnected: boolean
  mqttStatus: MqttStatus
  onChange24Hour: (is24Hour: boolean) => void
  onChangePhotoTransition: (transition: PhotoTransition) => void
  onChangePhotoIntervalSeconds: (seconds: PhotoIntervalSeconds) => void
  onChangeIdleTimeoutSeconds: (seconds: IdleTimeoutSeconds) => void
  onChangeIdleBehavior: (behavior: IdleBehavior) => void
  onChangeDebugMode: (enabled: boolean) => void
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

export function SettingsPage({
  is24Hour,
  photoTransition,
  photoIntervalSeconds,
  idleTimeoutSeconds,
  idleBehavior,
  debugMode,
  isBackendConnected,
  mqttStatus,
  onChange24Hour,
  onChangePhotoTransition,
  onChangePhotoIntervalSeconds,
  onChangeIdleTimeoutSeconds,
  onChangeIdleBehavior,
  onChangeDebugMode,
}: SettingsPageProps) {
  const mqttDisplay = getMqttStatusDisplay(mqttStatus)

  return (
    <main className="subpage-container">
      <div className="subpage-header">
        <div className="subpage-title">
          <Settings size={32} className="subpage-title-icon" />
          <div>
            <h1>Settings</h1>
            <p>Time format, photo transition, and connection status</p>
          </div>
        </div>
      </div>

      <div className="settings-list">
        {/* 12hr / 24hr Clock */}
        <section className="page-card setting-row setting-row-inline">
          <div className="setting-label-group">
            <Clock size={28} className="setting-icon" />
            <div>
              <span className="setting-title">Clock Format</span>
              <p className="setting-subtitle">Choose 12-hour or 24-hour time display</p>
            </div>
          </div>
          <div className="segmented-control" role="group" aria-label="Clock Format">
            <button
              type="button"
              className={`segmented-btn ${!is24Hour ? 'selected' : ''}`}
              aria-pressed={!is24Hour}
              onClick={() => onChange24Hour(false)}
            >
              12-Hour
            </button>
            <button
              type="button"
              className={`segmented-btn ${is24Hour ? 'selected' : ''}`}
              aria-pressed={is24Hour}
              onClick={() => onChange24Hour(true)}
            >
              24-Hour
            </button>
          </div>
        </section>

        {/* Background Photo Transition */}
        <section className="page-card setting-row setting-row-inline">
          <div className="setting-label-group">
            <ImageIcon size={28} className="setting-icon" />
            <div>
              <span className="setting-title">Photo Transition</span>
              <p className="setting-subtitle">Animation between picture-frame photos</p>
            </div>
          </div>
          <div
            className="segmented-control"
            role="group"
            aria-label="Background Photo Transition"
          >
            {TRANSITION_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segmented-btn segmented-btn-compact ${
                  photoTransition === option.value ? 'selected' : ''
                }`}
                aria-pressed={photoTransition === option.value}
                onClick={() => onChangePhotoTransition(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {/* Background Photo Timing */}
        <section className="page-card setting-row setting-row-inline">
          <div className="setting-label-group">
            <Timer size={28} className="setting-icon" />
            <div>
              <span className="setting-title">Photo Timing</span>
              <p className="setting-subtitle">How long each background photo stays on screen</p>
            </div>
          </div>
          <div
            className="segmented-control"
            role="group"
            aria-label="Background Photo Timing"
          >
            {INTERVAL_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segmented-btn segmented-btn-compact ${
                  photoIntervalSeconds === option.value ? 'selected' : ''
                }`}
                aria-pressed={photoIntervalSeconds === option.value}
                onClick={() => onChangePhotoIntervalSeconds(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {/* Screen Timeout */}
        <section className="page-card setting-row setting-row-inline">
          <div className="setting-label-group">
            <EyeOff size={28} className="setting-icon" />
            <div>
              <span className="setting-title">Screen Timeout</span>
              <p className="setting-subtitle">Hide controls after inactivity</p>
            </div>
          </div>
          <div
            className="segmented-control"
            role="group"
            aria-label="Screen Timeout"
          >
            {IDLE_TIMEOUT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segmented-btn segmented-btn-compact ${
                  idleTimeoutSeconds === option.value ? 'selected' : ''
                }`}
                aria-pressed={idleTimeoutSeconds === option.value}
                onClick={() => onChangeIdleTimeoutSeconds(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {/* Idle Display */}
        <section className="page-card setting-row setting-row-inline">
          <div className="setting-label-group">
            <Monitor size={28} className="setting-icon" />
            <div>
              <span className="setting-title">When Timed Out</span>
              <p className="setting-subtitle">What remains visible after timeout</p>
            </div>
          </div>
          <div
            className="segmented-control"
            role="group"
            aria-label="Idle Display Mode"
          >
            {IDLE_BEHAVIOR_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segmented-btn ${
                  idleBehavior === option.value ? 'selected' : ''
                }`}
                aria-pressed={idleBehavior === option.value}
                onClick={() => onChangeIdleBehavior(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {/* Debug Mode */}
        <section className="page-card setting-row setting-row-inline">
          <div className="setting-label-group">
            <Bug size={28} className="setting-icon" />
            <div>
              <span className="setting-title">Debug Mode</span>
              <p className="setting-subtitle">Show Debug area button on the main page</p>
            </div>
          </div>
          <div className="segmented-control" role="group" aria-label="Debug Mode">
            <button
              type="button"
              className={`segmented-btn ${!debugMode ? 'selected' : ''}`}
              aria-pressed={!debugMode}
              onClick={() => onChangeDebugMode(false)}
            >
              Off
            </button>
            <button
              type="button"
              className={`segmented-btn ${debugMode ? 'selected' : ''}`}
              aria-pressed={debugMode}
              onClick={() => onChangeDebugMode(true)}
            >
              On
            </button>
          </div>
        </section>

        {/* Pi Backend Status */}
        <section className="page-card setting-row setting-row-inline">
          <div className="setting-label-group">
            <Server size={28} className="setting-icon" />
            <div>
              <span className="setting-title">Pi Backend</span>
              <p className="setting-subtitle">Local FastAPI alarm & display service</p>
            </div>
          </div>
          <div className="status-pill">
            <span className={`status-dot ${isBackendConnected ? 'online' : 'offline'}`} />
            <span>{isBackendConnected ? 'Pi Backend Connected' : 'Connecting to Pi...'}</span>
          </div>
        </section>

        {/* AWS MQTT Status */}
        <section className="page-card setting-row setting-row-inline">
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
        </section>
      </div>
    </main>
  )
}
