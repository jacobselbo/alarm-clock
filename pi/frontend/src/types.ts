export interface Alarm {
  id: string
  time: string // "HH:MM"
  label: string
  days: string[] // ["mon", "tue", ...]
  enabled: boolean
  sound?: string
  bed_shaker?: boolean
  require_puzzle?: boolean
  skip_date?: string | null
}

export interface MessageCommand {
  text: string
  sender?: string
  duration_seconds?: number
  priority?: 'normal' | 'urgent'
}

export interface MediaCommand {
  url: string
  caption?: string
  media_type: 'image' | 'gif'
  duration_seconds?: number
}

export interface ActiveDisplayState {
  type: 'clock' | 'alarm' | 'message' | 'media'
  alarm?: Alarm
  message?: MessageCommand
  media?: MediaCommand
  expires_at?: string
}

export type PhotoTransition = 'fade' | 'slide' | 'zoom' | 'none'
export type PhotoIntervalSeconds = 30 | 60 | 120 | 300
export type IdleTimeoutSeconds = 15 | 30 | 60 | 120 | 0
export type IdleBehavior = 'photo-only' | 'clock-date'

export interface BackgroundPhoto {
  id: string
  url: string
  caption: string
}

export interface MqttStatus {
  connected: boolean
  status: 'unconfigured' | 'connecting' | 'connected' | 'disconnected' | 'error'
  endpoint?: string | null
  last_error?: string | null
  last_message_at?: string | null
}

export interface StatusResponse {
  current_time: string
  current_date: string
  display: ActiveDisplayState
  mqtt?: MqttStatus
}
