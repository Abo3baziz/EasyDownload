import type { DirectionPreference } from '../../shared/types/settings'

/**
 * Language subtags written right to left. The list covers the common RTL
 * locales Electron can report; unknown languages fall back to LTR.
 */
const RTL_LANGUAGES = new Set([
  'ar',
  'arc',
  'ckb',
  'dv',
  'fa',
  'he',
  'iw',
  'khw',
  'ks',
  'nqo',
  'ps',
  'sd',
  'ug',
  'ur',
  'yi'
])

export type ResolvedDirection = 'ltr' | 'rtl'

export function primaryLanguageTag(locale: string | null | undefined): string {
  if (!locale) {
    return ''
  }
  return locale.trim().toLowerCase().split(/[-_]/)[0] ?? ''
}

export function isRtlLocale(locale: string | null | undefined): boolean {
  return RTL_LANGUAGES.has(primaryLanguageTag(locale))
}

export function getSystemLanguages(): string[] {
  if (typeof navigator === 'undefined') {
    return []
  }
  const languages = Array.isArray(navigator.languages) ? [...navigator.languages] : []
  if (navigator.language) {
    languages.push(navigator.language)
  }
  return languages.filter((locale) => primaryLanguageTag(locale) !== '')
}

export function getSystemLocale(): string {
  return getSystemLanguages()[0] ?? 'en'
}

export function resolveSystemDirection(languages: readonly string[] = getSystemLanguages()): ResolvedDirection {
  const primary = languages.find((locale) => primaryLanguageTag(locale) !== '')
  return isRtlLocale(primary) ? 'rtl' : 'ltr'
}

export function resolveDirection(
  preference: DirectionPreference,
  languages: readonly string[] = getSystemLanguages()
): ResolvedDirection {
  return preference === 'system' ? resolveSystemDirection(languages) : preference
}
