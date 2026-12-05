import type { LanguagePreference } from '../i18n'

export type ThemePreference = 'system' | 'light' | 'dark'
export type DirectionPreference = 'system' | 'ltr' | 'rtl'

export type { LanguagePreference }

export interface ProxySettings {
  enabled: boolean
  url: string
  username: string
  password: string
}

export interface AppSettings {
  downloadDirectory: string
  notificationsEnabled: boolean
  concurrencyLimit: number
  theme: ThemePreference
  language: LanguagePreference
  direction: DirectionPreference
  proxy: ProxySettings
}

/**
 * User-editable preferences. The download directory is intentionally excluded:
 * it is owned by the main process and can only be changed through the native
 * directory dialog.
 */
export type SettingsPreferences = Pick<
  AppSettings,
  'notificationsEnabled' | 'concurrencyLimit' | 'theme' | 'language' | 'direction' | 'proxy'
>
