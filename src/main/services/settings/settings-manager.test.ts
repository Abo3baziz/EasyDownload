import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AppSettings } from '../../../shared/types/settings'
import { createSettingsManager, sanitizePersistedSettings } from './settings-manager'

const defaults: AppSettings = {
  downloadDirectory: 'C:\\Downloads',
  notificationsEnabled: true,
  concurrencyLimit: 1,
  theme: 'system',
  language: 'system',
  direction: 'system',
  proxy: {
    enabled: false,
    url: '',
    username: '',
    password: ''
  }
}

const PROXY_SETTINGS: AppSettings['proxy'] = {
  enabled: true,
  url: 'http://proxy.example.com:8080',
  username: 'user',
  password: 'secret'
}

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'ed-settings-'))
  try {
    await run(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

describe('createSettingsManager', () => {
  it('returns defaults when no settings file exists', async () => {
    await withTempDir(async (dir) => {
      const manager = createSettingsManager({ dir, defaults })
      await expect(manager.load()).resolves.toEqual(defaults)
    })
  })

  it('persists settings and reloads them', async () => {
    await withTempDir(async (dir) => {
      const manager = createSettingsManager({ dir, defaults })
      const updated: AppSettings = {
        downloadDirectory: 'C:\\Media',
        notificationsEnabled: false,
        concurrencyLimit: 3,
        theme: 'dark',
        language: 'ar',
        direction: 'rtl',
        proxy: PROXY_SETTINGS
      }
      await manager.save(updated)

      await expect(manager.load()).resolves.toEqual(updated)
      const raw = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'))
      expect(raw).toEqual(updated)
    })
  })

  it('merges partial settings files over defaults', async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        join(dir, 'settings.json'),
        JSON.stringify({ concurrencyLimit: 2 }),
        'utf8'
      )
      const manager = createSettingsManager({ dir, defaults })
      await expect(manager.load()).resolves.toEqual({ ...defaults, concurrencyLimit: 2 })
    })
  })

  it('falls back to defaults per field when stored values have invalid types', async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        join(dir, 'settings.json'),
        JSON.stringify({
          downloadDirectory: '',
          notificationsEnabled: 'yes',
          concurrencyLimit: 'abc',
          unrelated: true
        }),
        'utf8'
      )
      const manager = createSettingsManager({ dir, defaults })
      await expect(manager.load()).resolves.toEqual(defaults)
    })
  })

  it('keeps valid fields while dropping invalid ones', async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        join(dir, 'settings.json'),
        JSON.stringify({
          downloadDirectory: 'C:\\Media',
          concurrencyLimit: 99
        }),
        'utf8'
      )
      const manager = createSettingsManager({ dir, defaults })
      await expect(manager.load()).resolves.toEqual({
        ...defaults,
        downloadDirectory: 'C:\\Media'
      })
    })
  })

  it('ignores non-object settings files and returns defaults', async () => {
    await withTempDir(async (dir) => {
      await writeFile(join(dir, 'settings.json'), '"garbage"', 'utf8')
      const manager = createSettingsManager({ dir, defaults })
      await expect(manager.load()).resolves.toEqual(defaults)
    })
  })

  it('falls back to the backup file when the settings file is corrupt', async () => {
    await withTempDir(async (dir) => {
      await writeFile(join(dir, 'settings.json'), '{"downloadDir', 'utf8')
      const backup = { downloadDirectory: 'C:\\Media', concurrencyLimit: 3 }
      await writeFile(join(dir, 'settings.json.bak'), JSON.stringify(backup), 'utf8')
      const manager = createSettingsManager({ dir, defaults })

      await expect(manager.load()).resolves.toEqual({ ...defaults, ...backup })
    })
  })

  it('updates preferences without changing a custom download directory', async () => {
    await withTempDir(async (dir) => {
      const manager = createSettingsManager({ dir, defaults })
      await manager.save({ ...defaults, downloadDirectory: 'C:\\Custom' })

      const updated = await manager.updatePreferences({
        notificationsEnabled: false,
        concurrencyLimit: 4,
        theme: 'dark',
        language: 'ar',
        direction: 'rtl',
        proxy: PROXY_SETTINGS
      })

      expect(updated).toEqual({
        downloadDirectory: 'C:\\Custom',
        notificationsEnabled: false,
        concurrencyLimit: 4,
        theme: 'dark',
        language: 'ar',
        direction: 'rtl',
        proxy: PROXY_SETTINGS
      })
      await expect(manager.load()).resolves.toEqual(updated)
    })
  })

  it('falls back to the default directory when the persisted one is invalid', async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        join(dir, 'settings.json'),
        JSON.stringify({
          downloadDirectory: 'relative/path',
          notificationsEnabled: false,
          concurrencyLimit: 3
        }),
        'utf8'
      )
      const manager = createSettingsManager({
        dir,
        defaults,
        resolveDirectory: async () => {
          throw new Error('not a directory')
        }
      })

      await expect(manager.load()).resolves.toEqual({
        downloadDirectory: defaults.downloadDirectory,
        notificationsEnabled: false,
        concurrencyLimit: 3,
        theme: defaults.theme,
        language: defaults.language,
        direction: defaults.direction,
        proxy: defaults.proxy
      })
    })
  })

  it('keeps an absolute missing download directory for later use', async () => {
    await withTempDir(async (dir) => {
      const missing = resolve('media', 'missing-downloads')
      await writeFile(
        join(dir, 'settings.json'),
        JSON.stringify({ downloadDirectory: missing }),
        'utf8'
      )
      const manager = createSettingsManager({
        dir,
        defaults,
        resolveDirectory: async (path, options) => {
          if (options?.allowMissing && path === missing) {
            return path
          }
          throw new Error('not a directory')
        }
      })

      await expect(manager.load()).resolves.toEqual({
        ...defaults,
        downloadDirectory: missing
      })
    })
  })

  it('changes the download directory only through the dedicated operation', async () => {
    await withTempDir(async (dir) => {
      const manager = createSettingsManager({ dir, defaults })

      const updated = await manager.setDownloadDirectory('C:\\Media')

      expect(updated).toEqual({ ...defaults, downloadDirectory: 'C:\\Media' })
      await expect(manager.load()).resolves.toEqual(updated)
    })
  })

  it('serves subsequent loads from the cache instead of re-reading disk', async () => {
    await withTempDir(async (dir) => {
      const manager = createSettingsManager({ dir, defaults })
      await manager.save({ ...defaults, concurrencyLimit: 4 })

      await writeFile(
        join(dir, 'settings.json'),
        JSON.stringify({ ...defaults, concurrencyLimit: 9 }),
        'utf8'
      )

      await expect(manager.load()).resolves.toEqual({ ...defaults, concurrencyLimit: 4 })
    })
  })
})

describe('sanitizePersistedSettings', () => {
  it('accepts boundary concurrency limits', () => {
    expect(
      sanitizePersistedSettings({ concurrencyLimit: defaults.concurrencyLimit })
    ).toEqual({ concurrencyLimit: defaults.concurrencyLimit })
    expect(sanitizePersistedSettings({ concurrencyLimit: 10 })).toEqual({
      concurrencyLimit: 10
    })
  })

  it('rejects out-of-range or fractional concurrency limits', () => {
    expect(sanitizePersistedSettings({ concurrencyLimit: 0 })).toEqual({})
    expect(sanitizePersistedSettings({ concurrencyLimit: 11 })).toEqual({})
    expect(sanitizePersistedSettings({ concurrencyLimit: 2.5 })).toEqual({})
    expect(sanitizePersistedSettings({ concurrencyLimit: Number.NaN })).toEqual({})
  })

  it('accepts only known theme preferences', () => {
    expect(sanitizePersistedSettings({ theme: 'dark' })).toEqual({ theme: 'dark' })
    expect(sanitizePersistedSettings({ theme: 'light' })).toEqual({ theme: 'light' })
    expect(sanitizePersistedSettings({ theme: 'system' })).toEqual({ theme: 'system' })
    expect(sanitizePersistedSettings({ theme: 'sepia' })).toEqual({})
  })

  it('accepts only known layout direction preferences', () => {
    expect(sanitizePersistedSettings({ direction: 'system' })).toEqual({ direction: 'system' })
    expect(sanitizePersistedSettings({ direction: 'ltr' })).toEqual({ direction: 'ltr' })
    expect(sanitizePersistedSettings({ direction: 'rtl' })).toEqual({ direction: 'rtl' })
    expect(sanitizePersistedSettings({ direction: 'sideways' })).toEqual({})
  })

  it('accepts only known language preferences', () => {
    expect(sanitizePersistedSettings({ language: 'system' })).toEqual({ language: 'system' })
    expect(sanitizePersistedSettings({ language: 'en' })).toEqual({ language: 'en' })
    expect(sanitizePersistedSettings({ language: 'ar' })).toEqual({ language: 'ar' })
    expect(sanitizePersistedSettings({ language: 'fr' })).toEqual({})
  })

  it('keeps a valid proxy configuration', () => {
    expect(sanitizePersistedSettings({ proxy: PROXY_SETTINGS })).toEqual({
      proxy: PROXY_SETTINGS
    })
  })

  it('drops an invalid proxy configuration so defaults apply', () => {
    expect(
      sanitizePersistedSettings({
        proxy: {
          enabled: true,
          url: 'file:///C:/proxy',
          username: '',
          password: ''
        }
      })
    ).toEqual({})
    expect(
      sanitizePersistedSettings({
        proxy: {
          enabled: true,
          url: 'http://proxy.example.com:8080',
          username: '',
          password: 'secret'
        }
      })
    ).toEqual({})
  })
})

describe('proxy persistence', () => {
  it('persists proxy settings and reloads them', async () => {
    await withTempDir(async (dir) => {
      const manager = createSettingsManager({ dir, defaults })

      const updated = await manager.updatePreferences({
        notificationsEnabled: true,
        concurrencyLimit: 1,
        theme: 'system',
        language: 'system',
        direction: 'system',
        proxy: PROXY_SETTINGS
      })

      expect(updated.proxy).toEqual(PROXY_SETTINGS)
      const raw = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'))
      expect(raw.proxy).toEqual(PROXY_SETTINGS)
      await expect(manager.load()).resolves.toEqual(updated)
    })
  })

  it('falls back to a disabled proxy when the stored value is invalid', async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        join(dir, 'settings.json'),
        JSON.stringify({
          proxy: {
            enabled: true,
            url: 'ftp://proxy.example.com',
            username: '',
            password: ''
          }
        }),
        'utf8'
      )
      const manager = createSettingsManager({ dir, defaults })

      await expect(manager.load()).resolves.toEqual(defaults)
    })
  })
})
