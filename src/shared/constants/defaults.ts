export const DEFAULT_SETTINGS = {
  notificationsEnabled: true,
  concurrencyLimit: 1,
  theme: 'system',
  language: 'system',
  direction: 'system',
  minConcurrencyLimit: 1,
  maxConcurrencyLimit: 10
} as const

export const DEFAULT_PROXY_SETTINGS = {
  enabled: false,
  url: '',
  username: '',
  password: ''
} as const
