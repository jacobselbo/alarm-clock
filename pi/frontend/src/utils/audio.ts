export interface SoundClipConfig {
  label: string
  url: string
  startSeconds: number
  endSeconds?: number
  loop?: boolean
}

/**
 * Configure alarm sounds placed in `pi/frontend/public/sounds/`.
 * Adjust `startSeconds` and `endSeconds` to trim leading/trailing silence.
 */
export const ALARM_SOUNDS: Record<string, SoundClipConfig> = {
  digital: {
    label: 'Digital',
    url: '/sounds/digital.mp3',
    startSeconds: 0,
    // endSeconds: 10,
    loop: true,
  },
  mechanical: {
    label: 'Mechanical',
    url: '/sounds/mechanical.mp3',
    startSeconds: 0,
    // endSeconds: 10,
    loop: true,
  },
  mechanical2: {
    label: 'Mechanical 2',
    url: '/sounds/mechanical2.mp3',
    startSeconds: 0,
    // endSeconds: 10,
    loop: true,
  },
}

export const DEFAULT_ALARM_SOUND = 'digital'
export const RANDOM_ALARM_SOUND = 'random'

export const ALARM_SOUND_OPTIONS = [
  { value: RANDOM_ALARM_SOUND, label: 'Random' },
  ...Object.entries(ALARM_SOUNDS).map(([value, config]) => ({
    value,
    label: config.label,
  })),
]

let activeAlarmAudio: HTMLAudioElement | null = null
let activeCleanup: (() => void) | null = null
let activeRemoteAudio: HTMLAudioElement | null = null
let activeRemoteCleanup: (() => void) | null = null

export function setAlarmAudioVolume(volume: number): void {
  if (activeAlarmAudio) {
    activeAlarmAudio.volume = Math.max(0, Math.min(1, volume))
  }
}

export function setRemoteSoundVolume(volume: number): void {
  if (activeRemoteAudio) {
    activeRemoteAudio.volume = Math.max(0, Math.min(1, volume))
  }
}

export function stopRemoteSound(): void {
  if (activeRemoteCleanup) {
    activeRemoteCleanup()
    activeRemoteCleanup = null
  }
  if (activeRemoteAudio) {
    activeRemoteAudio.pause()
    activeRemoteAudio.currentTime = 0
    activeRemoteAudio = null
  }
}

export function playRemoteSound(
  url: string,
  options?: { volume?: number; onEnded?: () => void }
): void {
  stopRemoteSound()
  const audio = new Audio(url)
  audio.volume = Math.max(0, Math.min(1, options?.volume ?? 1))
  activeRemoteAudio = audio

  const handleEnded = () => {
    stopRemoteSound()
    options?.onEnded?.()
  }

  const handleError = () => {
    console.warn(`Could not load remote sound: ${url}`)
    stopRemoteSound()
    options?.onEnded?.()
  }

  audio.addEventListener('ended', handleEnded)
  audio.addEventListener('error', handleError)
  activeRemoteCleanup = () => {
    audio.removeEventListener('ended', handleEnded)
    audio.removeEventListener('error', handleError)
  }

  audio.play().catch((err) => {
    console.warn('Remote sound playback blocked or failed:', err)
    stopRemoteSound()
    options?.onEnded?.()
  })
}

export function stopAlarmAudio(): void {
  if (activeCleanup) {
    activeCleanup()
    activeCleanup = null
  }
  if (activeAlarmAudio) {
    activeAlarmAudio.pause()
    activeAlarmAudio.currentTime = 0
    activeAlarmAudio = null
  }
}

export function playAlarmAudio(
  soundKey = DEFAULT_ALARM_SOUND,
  options?: { loop?: boolean; volume?: number; onEnded?: () => void }
): void {
  stopAlarmAudio()

  const soundKeys = Object.keys(ALARM_SOUNDS)
  const resolvedKey =
    soundKey === RANDOM_ALARM_SOUND && soundKeys.length > 0
      ? soundKeys[Math.floor(Math.random() * soundKeys.length)]
      : soundKey

  const config = ALARM_SOUNDS[resolvedKey] ?? ALARM_SOUNDS[DEFAULT_ALARM_SOUND]
  if (!config) return

  const audio = new Audio(config.url)
  audio.volume = Math.max(0, Math.min(1, options?.volume ?? 1))
  activeAlarmAudio = audio

  const start = Math.max(0, config.startSeconds)
  const end = config.endSeconds
  const shouldLoop = options?.loop ?? config.loop ?? true

  const seekToStart = () => {
    try {
      audio.currentTime = start
    } catch {
      // Ignore seek errors before metadata is ready
    }
  }

  const handleLoadedMetadata = () => {
    seekToStart()
    audio.play().catch((err) => {
      console.warn('Alarm audio playback blocked or failed:', err)
      options?.onEnded?.()
    })
  }

  const handleTimeUpdate = () => {
    if (end !== undefined && audio.currentTime >= end) {
      if (shouldLoop) {
        seekToStart()
        audio.play().catch(() => {})
      } else {
        stopAlarmAudio()
        options?.onEnded?.()
      }
    }
  }

  const handleEnded = () => {
    if (shouldLoop) {
      seekToStart()
      audio.play().catch(() => {})
    } else {
      stopAlarmAudio()
      options?.onEnded?.()
    }
  }

  const handleError = () => {
    console.warn(`Could not load alarm sound: ${config.url}`)
    options?.onEnded?.()
  }

  audio.addEventListener('loadedmetadata', handleLoadedMetadata)
  audio.addEventListener('timeupdate', handleTimeUpdate)
  audio.addEventListener('ended', handleEnded)
  audio.addEventListener('error', handleError)

  activeCleanup = () => {
    audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
    audio.removeEventListener('timeupdate', handleTimeUpdate)
    audio.removeEventListener('ended', handleEnded)
    audio.removeEventListener('error', handleError)
  }

  // Trigger load & attempt play immediately
  audio.load()
}
