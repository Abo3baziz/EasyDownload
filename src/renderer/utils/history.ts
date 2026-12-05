import type { HistoryEntry } from '../../shared/types/history'

export interface DayGroup<T> {
  key: string
  label: string
  entries: T[]
}

export type HistoryDayGroup = DayGroup<HistoryEntry>

function isEnglishLocale(locale: string): boolean {
  return /^en(?:[-_]|$)/i.test(locale)
}

function relativeTimeFormat(locale: string): Intl.RelativeTimeFormat {
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
}

export function localDayKey(timestamp: number): string {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatRelativeTime(
  timestamp: number,
  now: number = Date.now(),
  locale = 'en'
): string {
  const diffMs = now - timestamp
  if (diffMs < 60_000) {
    return isEnglishLocale(locale) ? 'Just now' : relativeTimeFormat(locale).format(0, 'second')
  }
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) {
    return isEnglishLocale(locale)
      ? `${minutes} min ago`
      : relativeTimeFormat(locale).format(-minutes, 'minute')
  }
  const hours = Math.floor(minutes / 60)
  return isEnglishLocale(locale)
    ? `${hours} hour${hours === 1 ? '' : 's'} ago`
    : relativeTimeFormat(locale).format(-hours, 'hour')
}

export function formatLocalTime(timestamp: number, locale = 'en'): string {
  return new Date(timestamp).toLocaleTimeString(locale, {
    hour: 'numeric',
    minute: '2-digit'
  })
}

export function formatLocalDate(timestamp: number, locale = 'en'): string {
  return new Date(timestamp).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
}

function localDayKeyOffset(now: number, days: number): string {
  const date = new Date(now)
  date.setDate(date.getDate() + days)
  return localDayKey(date.getTime())
}

function translatedDayLabel(locale: string, days: number): string {
  if (isEnglishLocale(locale)) {
    return days === 0 ? 'Today' : 'Yesterday'
  }
  return relativeTimeFormat(locale).format(days === 0 ? 0 : -1, 'day')
}

export function formatEntryTime(
  timestamp: number,
  now: number = Date.now(),
  locale = 'en'
): string {
  const key = localDayKey(timestamp)
  if (key === localDayKey(now)) {
    return formatRelativeTime(timestamp, now, locale)
  }
  if (key === localDayKeyOffset(now, -1)) {
    return `${translatedDayLabel(locale, -1)} ${formatLocalTime(timestamp, locale)}`
  }
  return `${formatLocalDate(timestamp, locale)} · ${formatLocalTime(timestamp, locale)}`
}

export function groupByDay<T extends { createdAt: number }>(
  entries: T[],
  now: number = Date.now(),
  locale = 'en'
): DayGroup<T>[] {
  const todayKey = localDayKey(now)
  const yesterdayKey = localDayKeyOffset(now, -1)
  const sorted = [...entries].sort((a, b) => b.createdAt - a.createdAt)
  const groups = new Map<string, T[]>()
  for (const entry of sorted) {
    const key = localDayKey(entry.createdAt)
    const list = groups.get(key) ?? []
    list.push(entry)
    groups.set(key, list)
  }
  return [...groups.entries()]
    .map(([key, groupEntries]) => ({
      key,
      label:
        key === todayKey
          ? translatedDayLabel(locale, 0)
          : key === yesterdayKey
            ? translatedDayLabel(locale, -1)
            : formatLocalDate(groupEntries[0].createdAt, locale),
      entries: groupEntries
    }))
    .sort((a, b) => (a.key < b.key ? 1 : -1))
}

export function groupHistoryByDay(
  entries: HistoryEntry[],
  now: number = Date.now(),
  locale = 'en'
): HistoryDayGroup[] {
  return groupByDay(entries, now, locale)
}
