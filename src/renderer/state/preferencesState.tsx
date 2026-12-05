import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type {
  DirectionPreference,
  LanguagePreference,
  ThemePreference
} from '../../shared/types/settings'
import {
  languageDirection,
  languageLocale,
  resolveLanguage,
  translate
} from '../../shared/i18n'
import type { Language, TextDirection, TranslationKey, TranslationParams } from '../../shared/i18n'
import { getSystemLanguages } from '../utils/locale'
import { useMediaDownloader } from '../hooks/useMediaDownloader'

export interface PreferenceValues {
  theme: ThemePreference
  language: LanguagePreference
  direction: DirectionPreference
}

interface PreferencesContextValue {
  theme: ThemePreference
  languagePreference: LanguagePreference
  directionPreference: DirectionPreference
  language: Language
  direction: TextDirection
  locale: string
  t: (key: TranslationKey, params?: TranslationParams) => string
  applyPreferences: (preferences: PreferenceValues) => void
}

const DEFAULT_PREFERENCES: PreferenceValues = {
  theme: 'system',
  language: 'system',
  direction: 'system'
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null)

/**
 * Owns the persisted appearance, language, and layout direction preferences.
 * Settings are loaded once; the resolved language and direction are applied to
 * the document root together so `lang`, `dir`, dates, and copy stay in sync.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const api = useMediaDownloader()
  const [theme, setTheme] = useState<ThemePreference>(DEFAULT_PREFERENCES.theme)
  const [languagePreference, setLanguagePreference] = useState<LanguagePreference>(
    DEFAULT_PREFERENCES.language
  )
  const [directionPreference, setDirectionPreference] = useState<DirectionPreference>(
    DEFAULT_PREFERENCES.direction
  )
  const [language, setLanguage] = useState<Language>(() =>
    resolveLanguage('system', getSystemLanguages())
  )
  const [direction, setDirection] = useState<TextDirection>(() => languageDirection(language))

  const applyPreferences = useCallback((next: PreferenceValues) => {
    const nextLanguage = resolveLanguage(next.language, getSystemLanguages())
    const nextDirection =
      next.direction === 'system' ? languageDirection(nextLanguage) : next.direction
    setTheme(next.theme)
    setLanguagePreference(next.language)
    setDirectionPreference(next.direction)
    setLanguage(nextLanguage)
    setDirection(nextDirection)
    document.documentElement.lang = languageLocale(nextLanguage)
    document.documentElement.dir = nextDirection
    document.documentElement.dataset['theme'] = next.theme
  }, [])

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(language, key, params),
    [language]
  )

  useEffect(() => {
    applyPreferences(DEFAULT_PREFERENCES)
    let cancelled = false
    void api
      .getSettings()
      .then((result) => {
        if (!cancelled && result.ok) {
          applyPreferences({
            theme: result.data.theme,
            language: result.data.language,
            direction: result.data.direction
          })
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [api, applyPreferences])

  return (
    <PreferencesContext.Provider
      value={{
        theme,
        languagePreference,
        directionPreference,
        language,
        direction,
        locale: languageLocale(language),
        t,
        applyPreferences
      }}
    >
      {children}
    </PreferencesContext.Provider>
  )
}

/**
 * Optional so isolated pages and tests can render without the provider. The
 * fallback uses the system language with English as the final fallback.
 */
export function useLocale(): Omit<PreferencesContextValue, 'theme' | 'applyPreferences'> {
  const context = useContext(PreferencesContext)
  if (context) {
    const { theme: _theme, applyPreferences: _apply, ...locale } = context
    return locale
  }
  const language = resolveLanguage('system', getSystemLanguages())
  return {
    languagePreference: 'system',
    directionPreference: 'system',
    language,
    direction: languageDirection(language),
    locale: languageLocale(language),
    t: (key, params) => translate(language, key, params)
  }
}

/** Convenience alias for components that only need the translator. */
export function useTranslation(): {
  t: (key: TranslationKey, params?: TranslationParams) => string
  language: Language
  locale: string
} {
  const { t, language, locale } = useLocale()
  return { t, language, locale }
}

/** Optional so isolated pages can render without the provider (tests, previews). */
export function usePreferences(): PreferencesContextValue {
  return (
    useContext(PreferencesContext) ?? {
      ...DEFAULT_PREFERENCES,
      languagePreference: 'system',
      directionPreference: 'system',
      language: resolveLanguage('system', getSystemLanguages()),
      direction: languageDirection(resolveLanguage('system', getSystemLanguages())),
      locale: languageLocale(resolveLanguage('system', getSystemLanguages())),
      t: (key, params) =>
        translate(resolveLanguage('system', getSystemLanguages()), key, params),
      applyPreferences: () => undefined
    }
  )
}
