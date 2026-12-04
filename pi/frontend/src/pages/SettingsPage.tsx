import {
  Bug,
  Clock,
  Cloud,
  EyeOff,
  Image as ImageIcon,
  Monitor,
  Server,
  Settings,
  Timer,
} from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { SegmentedControl, type SegmentedOption } from '../components/SegmentedControl'
import type {
  IdleBehavior,
  IdleTimeoutSeconds,
  MqttStatus,
  PhotoIntervalSeconds,
  PhotoTransition,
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
  { value: 60, label: '60s' },
  { value: 120, label: '2m' },
  { value: 300, label: '5m' },
]

const IDLE_TIMEOUT_OPTIONS: SegmentedOption<IdleTimeoutSeconds>[] = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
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
      <PageHeader
        icon={<Settings size={32} />}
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
        </section>

        <section className="page-card pixel-frame settings-group-card">
          <h2 className="settings-group-heading">System &amp; Connections</h2>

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
        </section>
      </div>
    </main>
  )
}
