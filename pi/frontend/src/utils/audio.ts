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
    endSeconds: 5,
    loop: true,
  },
  mechanical: {
    label: 'Mechanical',
    url: '/sounds/mechanical.mp3',
    startSeconds: 0,
    endSeconds: 13,
    loop: true,
  },
  mechanical2: {
    label: 'Mechanical 2',
    url: '/sounds/mechanical2.mp3',
    startSeconds: 0,
    // endSeconds: 5,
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

let activeAudioCtx: AudioContext | null = null
let activeSourceNode: AudioBufferSourceNode | null = null
let activeGainNode: GainNode | null = null
let activePlayToken = 0
const decodedBufferCache = new Map<string, AudioBuffer>()

let activeRemoteAudio: HTMLAudioElement | null = null
let activeRemoteCleanup: (() => void) | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!activeAudioCtx) {
    activeAudioCtx = new Ctor()
  }
  if (activeAudioCtx.state === 'suspended') {
    activeAudioCtx.resume().catch(() => { })
  }
  return activeAudioCtx
}

export function setAlarmAudioVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, volume))
  if (activeGainNode && activeAudioCtx) {
    activeGainNode.gain.cancelScheduledValues(activeAudioCtx.currentTime)
    activeGainNode.gain.setValueAtTime(clamped, activeAudioCtx.currentTime)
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
  activePlayToken += 1
  if (activeSourceNode) {
    activeSourceNode.onended = null
    try {
      activeSourceNode.stop()
    } catch {
      // Ignore if already stopped
    }
    try {
      activeSourceNode.disconnect()
    } catch {
      // Ignore disconnect errors
    }
    activeSourceNode = null
  }
  if (activeGainNode) {
    try {
      activeGainNode.disconnect()
    } catch {
      // Ignore disconnect errors
    }
    activeGainNode = null
  }
}

export function playAlarmAudio(
  soundKey = DEFAULT_ALARM_SOUND,
  options?: { loop?: boolean; volume?: number; rampSeconds?: number; onEnded?: () => void }
): void {
  stopAlarmAudio()

  const soundKeys = Object.keys(ALARM_SOUNDS)
  const resolvedKey =
    soundKey === RANDOM_ALARM_SOUND && soundKeys.length > 0
      ? soundKeys[Math.floor(Math.random() * soundKeys.length)]
      : soundKey

  const config = ALARM_SOUNDS[resolvedKey] ?? ALARM_SOUNDS[DEFAULT_ALARM_SOUND]
  if (!config) return

  const ctx = getAudioContext()
  if (!ctx) return

  const token = ++activePlayToken
  const targetVolume = Math.max(0, Math.min(1, options?.volume ?? 1))
  const rampSeconds = Math.max(0, options?.rampSeconds ?? 0)
  const startVolume = rampSeconds > 0 ? Math.max(0.05, targetVolume * 0.15) : targetVolume
  const shouldLoop = options?.loop ?? config.loop ?? true

  const startPlayback = (buffer: AudioBuffer) => {
    if (token !== activePlayToken) return

    const source = ctx.createBufferSource()
    source.buffer = buffer

    const start = Math.max(0, Math.min(config.startSeconds, buffer.duration))
    const end =
      config.endSeconds !== undefined
        ? Math.max(start, Math.min(config.endSeconds, buffer.duration))
        : buffer.duration

    if (shouldLoop) {
      source.loop = true
      source.loopStart = start
      source.loopEnd = end
    }

    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(startVolume, now)
    if (rampSeconds > 0 && targetVolume > startVolume) {
      gain.gain.linearRampToValueAtTime(targetVolume, now + rampSeconds)
    }

    source.connect(gain)
    gain.connect(ctx.destination)

    source.onended = () => {
      if (token !== activePlayToken) return
      if (!shouldLoop) {
        stopAlarmAudio()
        options?.onEnded?.()
      }
    }

    activeSourceNode = source
    activeGainNode = gain

    if (shouldLoop) {
      source.start(0, start)
    } else {
      source.start(0, start, Math.max(0, end - start))
    }
  }

  const cached = decodedBufferCache.get(config.url)
  if (cached) {
    startPlayback(cached)
    return
  }

  fetch(config.url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.arrayBuffer()
    })
    .then((arrayBuf) => ctx.decodeAudioData(arrayBuf))
    .then((decoded) => {
      decodedBufferCache.set(config.url, decoded)
      startPlayback(decoded)
    })
    .catch((err) => {
      if (token !== activePlayToken) return
      console.warn(`Could not load alarm sound (${config.url}):`, err)
      options?.onEnded?.()
    })
}
