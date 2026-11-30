import { Clock, Cloud, Image as ImageIcon, Server, Settings, Timer } from 'lucide-react'
import type { MqttStatus, PhotoIntervalSeconds, PhotoTransition } from '../types'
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

interface SettingsPageProps {
  is24Hour: boolean
  photoTransition: PhotoTransition
  photoIntervalSeconds: PhotoIntervalSeconds
  isBackendConnected: boolean
  mqttStatus: MqttStatus
  onChange24Hour: (is24Hour: boolean) => void
  onChangePhotoTransition: (transition: PhotoTransition) => void
  onChangePhotoIntervalSeconds: (seconds: PhotoIntervalSeconds) => void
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
  isBackendConnected,
  mqttStatus,
  onChange24Hour,
  onChangePhotoTransition,
  onChangePhotoIntervalSeconds,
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
