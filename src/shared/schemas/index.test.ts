import { describe, expect, it } from 'vitest'
import {
  downloadOptionsSchema,
  inspectUrlSchema,
  proxySettingsSchema,
  settingsPreferencesSchema,
  urlSchema
} from './index'

const VALID_URL = 'https://example.com/watch?v=1'

const PROXY = {
  enabled: false,
  url: '',
  username: '',
  password: ''
}

describe('urlSchema', () => {
  it('accepts http and https URLs', () => {
    expect(urlSchema.safeParse('http://example.com/video').success).toBe(true)
    expect(urlSchema.safeParse(VALID_URL).success).toBe(true)
  })

  it.each(['file:///C:/Windows/system32/cmd.exe', 'ftp://example.com/video.mp4'])(
    'rejects non-http(s) scheme: %s',
    (value) => {
      expect(urlSchema.safeParse(value).success).toBe(false)
    }
  )
})

describe('downloadOptionsSchema', () => {
  it('rejects downloads targeting non-http(s) URLs', () => {
    const result = downloadOptionsSchema.safeParse({
      url: 'file:///etc/passwd',
      formatId: '18',
      directory: 'D:\\Downloads'
    })
    expect(result.success).toBe(false)
  })

  it('accepts valid download options', () => {
    const result = downloadOptionsSchema.safeParse({
      url: VALID_URL,
      formatId: '18',
      directory: 'D:\\Downloads'
    })
    expect(result.success).toBe(true)
  })
})

describe('inspectUrlSchema', () => {
  it('rejects non-http(s) URLs', () => {
    expect(inspectUrlSchema.safeParse({ url: 'javascript:alert(1)' }).success).toBe(false)
  })
})

describe('settingsPreferencesSchema', () => {
  it('rejects a renderer-supplied download directory', () => {
    const result = settingsPreferencesSchema.safeParse({
      downloadDirectory: 'C:\\',
      notificationsEnabled: true,
      concurrencyLimit: 1,
      theme: 'system',
      language: 'system',
      direction: 'system',
      proxy: PROXY
    })
    expect(result.success).toBe(false)
  })

  it('accepts preferences without a download directory', () => {
    const result = settingsPreferencesSchema.safeParse({
      notificationsEnabled: false,
      concurrencyLimit: 3,
      theme: 'dark',
      language: 'ar',
      direction: 'rtl',
      proxy: PROXY
    })
    expect(result.success).toBe(true)
  })

  it('rejects an unknown theme', () => {
    const result = settingsPreferencesSchema.safeParse({
      notificationsEnabled: false,
      concurrencyLimit: 3,
      theme: 'sepia',
      language: 'system',
      direction: 'system',
      proxy: PROXY
    })
    expect(result.success).toBe(false)
  })

  it('rejects an unknown language', () => {
    const result = settingsPreferencesSchema.safeParse({
      notificationsEnabled: false,
      concurrencyLimit: 3,
      theme: 'system',
      language: 'fr',
      direction: 'system',
      proxy: PROXY
    })
    expect(result.success).toBe(false)
  })

  it('rejects an unknown layout direction', () => {
    const result = settingsPreferencesSchema.safeParse({
      notificationsEnabled: false,
      concurrencyLimit: 3,
      theme: 'system',
      language: 'system',
      direction: 'sideways',
      proxy: PROXY
    })
    expect(result.success).toBe(false)
  })

  it('requires a language preference', () => {
    const result = settingsPreferencesSchema.safeParse({
      notificationsEnabled: false,
      concurrencyLimit: 3,
      theme: 'system',
      direction: 'system',
      proxy: PROXY
    })
    expect(result.success).toBe(false)
  })

  it('requires a layout direction', () => {
    const result = settingsPreferencesSchema.safeParse({
      notificationsEnabled: false,
      concurrencyLimit: 3,
      theme: 'system',
      language: 'system',
      proxy: PROXY
    })
    expect(result.success).toBe(false)
  })

  it('requires the proxy block so stale renderers cannot drop it silently', () => {
    const result = settingsPreferencesSchema.safeParse({
      notificationsEnabled: false,
      concurrencyLimit: 3,
      theme: 'dark',
      language: 'system',
      direction: 'system'
    })
    expect(result.success).toBe(false)
  })
})

describe('proxySettingsSchema', () => {
  it('accepts a disabled proxy with an empty URL', () => {
    expect(proxySettingsSchema.safeParse(PROXY).success).toBe(true)
  })

  it('accepts a disabled proxy with a stale URL so it can be switched off', () => {
    expect(proxySettingsSchema.safeParse({ ...PROXY, url: 'not a url' }).success).toBe(true)
  })

  it('accepts an enabled proxy with authentication', () => {
    const result = proxySettingsSchema.safeParse({
      enabled: true,
      url: 'socks5://proxy.example.com:1080',
      username: 'user',
      password: 'secret'
    })
    expect(result.success).toBe(true)
  })

  it('rejects an enabled proxy without a URL', () => {
    const result = proxySettingsSchema.safeParse({ ...PROXY, enabled: true })
    expect(result.success).toBe(false)
  })

  it('rejects an unsupported proxy scheme', () => {
    const result = proxySettingsSchema.safeParse({
      ...PROXY,
      enabled: true,
      url: 'file:///C:/proxy'
    })
    expect(result.success).toBe(false)
  })

  it('rejects credentials embedded in the proxy URL', () => {
    const result = proxySettingsSchema.safeParse({
      ...PROXY,
      enabled: true,
      url: 'http://user:secret@proxy.example.com:8080'
    })
    expect(result.success).toBe(false)
  })

  it('rejects a password without a username', () => {
    const result = proxySettingsSchema.safeParse({
      ...PROXY,
      enabled: true,
      url: 'http://proxy.example.com:8080',
      password: 'secret'
    })
    expect(result.success).toBe(false)
  })

  it('rejects unknown proxy fields', () => {
    const result = proxySettingsSchema.safeParse({ ...PROXY, bypass: true })
    expect(result.success).toBe(false)
  })
})
