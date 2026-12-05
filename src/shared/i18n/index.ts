import { en } from './en'
import type { TranslationKey } from './en'
import { ar } from './ar'

export type { TranslationKey }

export type Language = 'en' | 'ar'
export type LanguagePreference = 'system' | Language
export type TextDirection = 'ltr' | 'rtl'
export type TranslationParams = Record<string, string | number>

export const DEFAULT_LANGUAGE: Language = 'en'

export const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = {
  en,
  ar
}

/**
 * Resolves the interface language. `system` follows the first preferred system
 * language: Arabic locales use Arabic, everything else falls back to English.
 */
export function resolveLanguage(
  preference: LanguagePreference,
  systemLanguages: readonly string[] = []
): Language {
  if (preference !== 'system') {
    return preference
  }
  const primary = primaryLanguageTag(systemLanguages[0])
  return primary === 'ar' ? 'ar' : DEFAULT_LANGUAGE
}

/** Locale tag used for dates, relative times, and day labels. */
export function languageLocale(language: Language): string {
  return language
}

export function languageDirection(language: Language): TextDirection {
  return language === 'ar' ? 'rtl' : 'ltr'
}

export function translate(
  language: Language,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const template = DICTIONARIES[language][key]
  if (!params) {
    return template
  }
  const numberFormat = new Intl.NumberFormat(language === 'ar' ? 'ar-u-nu-arab' : 'en')
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = params[name]
    return value === undefined
      ? placeholder
      : typeof value === 'number'
        ? numberFormat.format(value)
        : value
  })
}

function primaryLanguageTag(locale: string | undefined): string {
  if (!locale) {
    return ''
  }
  return locale.trim().toLowerCase().split(/[-_]/)[0] ?? ''
}
