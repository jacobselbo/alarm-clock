import type { Alarm } from '../types'

export const ALL_DAYS = [
  { key: 'mon', label: 'M' },
  { key: 'tue', label: 'T' },
  { key: 'wed', label: 'W' },
  { key: 'thu', label: 'T' },
  { key: 'fri', label: 'F' },
  { key: 'sat', label: 'S' },
  { key: 'sun', label: 'S' },
]

const JS_DAY_TO_KEY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

export function readStoredBoolean(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : raw === 'true'
  } catch {
    return fallback
  }
}

export function formatAlarmTime(time24: string, is24Hour: boolean): string {
  if (is24Hour) return time24
  const [hStr, mStr] = time24.split(':')
  const h = Number(hStr)
  if (Number.isNaN(h) || !mStr) return time24
  const period = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${h12}:${mStr} ${period}`
}

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function findNextAlarmMatch(
  alarms: Alarm[],
  now: Date
): { alarm: Alarm; deltaMinutes: number } | null {
  const enabledAlarms = alarms.filter((a) => a.enabled)
  if (!enabledAlarms.length) return null

  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const nowDay = now.getDay()

  let bestAlarm: Alarm | null = null
  let bestDeltaMinutes = Infinity

  for (const alarm of enabledAlarms) {
    const [hStr, mStr] = alarm.time.split(':')
    const alarmMinutes = Number(hStr) * 60 + Number(mStr)
    if (Number.isNaN(alarmMinutes)) continue

    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      const candidateDayKey = JS_DAY_TO_KEY[(nowDay + dayOffset) % 7]
      const matchesDay =
        alarm.days.length === 0 || alarm.days.includes(candidateDayKey)
      if (!matchesDay) continue

      if (dayOffset === 0 && alarmMinutes <= nowMinutes) continue

      const candidateDate = new Date(now)
      candidateDate.setDate(now.getDate() + dayOffset)
      if (alarm.skip_date && alarm.skip_date === toLocalDateStr(candidateDate)) {
        continue
      }

      const delta = dayOffset * 1440 + (alarmMinutes - nowMinutes)
      if (delta < bestDeltaMinutes) {
        bestDeltaMinutes = delta
        bestAlarm = alarm
      }
      break
    }
  }

  return bestAlarm ? { alarm: bestAlarm, deltaMinutes: bestDeltaMinutes } : null
}

export function getNextUpcomingAlarm(alarms: Alarm[], now: Date): Alarm | null {
  return findNextAlarmMatch(alarms, now)?.alarm ?? null
}

export function getMinutesUntilNextAlarm(alarms: Alarm[], now: Date): number | null {
  return findNextAlarmMatch(alarms, now)?.deltaMinutes ?? null
}

export function formatTimerRemaining(endsAtIso: string, now: Date): string | null {
  const endMs = new Date(endsAtIso).getTime()
  if (Number.isNaN(endMs)) return null
  const remainingSec = Math.max(0, Math.ceil((endMs - now.getTime()) / 1000))
  const mins = Math.floor(remainingSec / 60)
  const secs = remainingSec % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}
