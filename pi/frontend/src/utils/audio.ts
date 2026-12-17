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

export type SoundMachineKind = 'rain' | 'brown' | 'ocean' | 'fan'

export const SOUND_MACHINE_SOUNDS: Record<SoundMachineKind, { label: string }> = {
  rain: { label: 'Soft Rain' },
  brown: { label: 'Brown Noise' },
  ocean: { label: 'Ocean Waves' },
  fan: { label: 'Fan' },
}

export const DEFAULT_SOUND_MACHINE_SOUND: SoundMachineKind = 'rain'

export const SOUND_MACHINE_OPTIONS = Object.entries(SOUND_MACHINE_SOUNDS).map(
  ([value, config]) => ({
    value,
    label: config.label,
  })
)

let activeAudioCtx: AudioContext | null = null
let activeSourceNode: AudioBufferSourceNode | null = null
let activeGainNode: GainNode | null = null
let activePlayToken = 0
const decodedBufferCache = new Map<string, AudioBuffer>()

let activeSoundMachineSource: AudioBufferSourceNode | null = null
let activeSoundMachineGain: GainNode | null = null
let activeSoundMachineLfo: OscillatorNode | null = null
let activeSoundMachineFilter: BiquadFilterNode | null = null
const soundMachineBufferCache = new Map<SoundMachineKind, AudioBuffer>()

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

function createNoiseBuffer(ctx: AudioContext, kind: SoundMachineKind): AudioBuffer {
  const cached = soundMachineBufferCache.get(kind)
  if (cached && cached.sampleRate === ctx.sampleRate) {
    return cached
  }

  const durationSeconds = 8
  const length = ctx.sampleRate * durationSeconds
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)

  if (kind === 'fan') {
    let lastOut = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      lastOut = (lastOut + 0.03 * white) / 1.03
      const hum = Math.sin((2 * Math.PI * 58 * i) / ctx.sampleRate) * 0.035
      data[i] = lastOut * 1.45 + hum
    }
  } else if (kind === 'brown') {
    let lastOut = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      lastOut = (lastOut + 0.02 * white) / 1.02
      data[i] = lastOut * 1.8
    }
  } else {
    // Pink noise (Paul Kellet's refined method) for soft rain and ocean waves
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let b3 = 0
    let b4 = 0
    let b5 = 0
    let b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06
      b6 = white * 0.115926
    }
  }

  // Crossfade loop boundary (first/last 2048 samples) for click-free looping
  const fadeSamples = Math.min(2048, Math.floor(length / 8))
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples
    const endIdx = length - fadeSamples + i
    data[i] = data[i] * t + data[endIdx] * (1 - t)
  }

  soundMachineBufferCache.set(kind, buffer)
  return buffer
}

export function setSoundMachineVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, volume))
  if (activeSoundMachineGain && activeAudioCtx) {
    activeSoundMachineGain.gain.cancelScheduledValues(activeAudioCtx.currentTime)
    activeSoundMachineGain.gain.setValueAtTime(clamped, activeAudioCtx.currentTime)
  }
}

export function stopSoundMachineAudio(): void {
  if (activeSoundMachineLfo) {
    try {
      activeSoundMachineLfo.stop()
      activeSoundMachineLfo.disconnect()
    } catch {
      // Ignore
    }
    activeSoundMachineLfo = null
  }
  if (activeSoundMachineSource) {
    try {
      activeSoundMachineSource.stop()
      activeSoundMachineSource.disconnect()
    } catch {
      // Ignore
    }
    activeSoundMachineSource = null
  }
  if (activeSoundMachineFilter) {
    try {
      activeSoundMachineFilter.disconnect()
    } catch {
      // Ignore
    }
    activeSoundMachineFilter = null
  }
  if (activeSoundMachineGain) {
    try {
      activeSoundMachineGain.disconnect()
    } catch {
      // Ignore
    }
    activeSoundMachineGain = null
  }
}

export function playSoundMachineAudio(
  soundKey: string = DEFAULT_SOUND_MACHINE_SOUND,
  options?: { volume?: number }
): void {
  stopSoundMachineAudio()

  const kind: SoundMachineKind =
    soundKey in SOUND_MACHINE_SOUNDS
      ? (soundKey as SoundMachineKind)
      : DEFAULT_SOUND_MACHINE_SOUND

  const ctx = getAudioContext()
  if (!ctx) return

  const buffer = createNoiseBuffer(ctx, kind)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true

  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = kind === 'rain' ? 2400 : kind === 'ocean' ? 950 : kind === 'fan' ? 650 : 500

  const gain = ctx.createGain()
  const targetVolume = Math.max(0, Math.min(1, options?.volume ?? 0.5))
  gain.gain.setValueAtTime(targetVolume, ctx.currentTime)

  source.connect(filter)

  if (kind === 'ocean') {
    const waveGain = ctx.createGain()
    waveGain.gain.setValueAtTime(0.65, ctx.currentTime)
    const lfo = ctx.createOscillator()
    const lfoDepth = ctx.createGain()
    lfo.frequency.value = 0.11
    lfoDepth.gain.value = 0.35
    lfo.connect(lfoDepth)
    lfoDepth.connect(waveGain.gain)
    filter.connect(waveGain)
    waveGain.connect(gain)
    lfo.start()
    activeSoundMachineLfo = lfo
  } else {
    filter.connect(gain)
  }

  gain.connect(ctx.destination)
  source.start(0)

  activeSoundMachineSource = source
  activeSoundMachineFilter = filter
  activeSoundMachineGain = gain
}
