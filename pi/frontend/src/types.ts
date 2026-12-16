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
  text?: string
  sender?: string
  media_url?: string
  media_type?: 'image' | 'gif'
}

export interface MediaCommand {
  url: string
  caption?: string
  media_type: 'image' | 'gif'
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
export type VolumeLevel = 0.25 | 0.5 | 0.75 | 1

export interface SoundCommand {
  id?: string
  url: string
  title?: string
  mode: 'play_now' | 'after_next_alarm'
}

export interface BackgroundPhoto {
  id: string
  url: string
  caption?: string | null
  location?: string | null
  message?: string | null
  crop_x?: number | null
  crop_y?: number | null
  fit?: 'cover' | 'contain' | null
}

export interface MqttStatus {
  connected: boolean
  status: 'unconfigured' | 'connecting' | 'connected' | 'disconnected' | 'error'
  endpoint?: string | null
  last_error?: string | null
  last_message_at?: string | null
}

export interface ActiveTimer {
  id: string
  label: string
  ends_at: string
  total_seconds: number
}

export interface SavedMessage {
  id: string
  text?: string | null
  sender?: string | null
  media_url?: string | null
  media_type?: 'image' | 'gif' | null
  after_dismiss_audio_url?: string | null
  saved_at: string
}

export interface StatusResponse {
  current_time: string
  current_date: string
  version?: string
  display: ActiveDisplayState
  active_sound?: SoundCommand | null
  queued_sound?: SoundCommand | null
  active_timer?: ActiveTimer | null
  reunion_dates?: string[] | null
  mqtt?: MqttStatus
}

export type WeatherCondition =
  | 'sunny'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'raining'
  | 'storm'
  | 'snowing'

export interface WeatherInfo {
  available: boolean
  temperature: number | null
  unit: string
  condition: WeatherCondition
  is_day: boolean
  weather_code: number | null
}
