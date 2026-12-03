export interface AppSettings {
  downloadDirectory: string
  notificationsEnabled: boolean
  concurrencyLimit: number
}

/**
 * User-editable preferences. The download directory is intentionally excluded:
 * it is owned by the main process and can only be changed through the native
 * directory dialog.
 */
export type SettingsPreferences = Pick<
  AppSettings,
  'notificationsEnabled' | 'concurrencyLimit'
>
