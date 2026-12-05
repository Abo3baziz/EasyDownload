import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import type { AppSettings, SettingsPreferences } from '../../../shared/types/settings'
import { DEFAULT_SETTINGS } from '../../../shared/constants/defaults'
import {
  directionPreferenceSchema,
  languagePreferenceSchema,
  proxySettingsSchema,
  themePreferenceSchema
} from '../../../shared/schemas'
import { AppError } from '../../utils/errors'
import { describeError, isMissingFileError } from '../../utils/fs-errors'
import { backupPathFor, writeFileAtomic } from '../../utils/atomic-file'

export interface SettingsManager {
  load(): Promise<AppSettings>
  save(settings: AppSettings): Promise<AppSettings>
  updatePreferences(preferences: SettingsPreferences): Promise<AppSettings>
  setDownloadDirectory(directory: string): Promise<AppSettings>
}

export interface SettingsManagerOptions {
  dir: string
  fileName?: string
  defaults: AppSettings
  resolveDirectory?: (path: string, options?: { allowMissing?: boolean }) => Promise<string>
}

const persistedFieldSchemas = {
  downloadDirectory: z.string().min(1),
  notificationsEnabled: z.boolean(),
  concurrencyLimit: z
    .number()
    .int()
    .min(DEFAULT_SETTINGS.minConcurrencyLimit)
    .max(DEFAULT_SETTINGS.maxConcurrencyLimit),
  theme: themePreferenceSchema,
  language: languagePreferenceSchema,
  direction: directionPreferenceSchema,
  proxy: proxySettingsSchema
} as const

export function sanitizePersistedSettings(raw: unknown): Partial<AppSettings> {
  if (typeof raw !== 'object' || raw === null) {
    return {}
  }
  const candidate = raw as Record<string, unknown>
  const clean: Partial<AppSettings> = {}
  for (const [key, schema] of Object.entries(persistedFieldSchemas)) {
    const result = schema.safeParse(candidate[key])
    if (result.success) {
      ;(clean as Record<string, unknown>)[key] = result.data
    }
  }
  return clean
}

export function createSettingsManager(options: SettingsManagerOptions): SettingsManager {
  const filePath = join(options.dir, options.fileName ?? 'settings.json')
  const backupPath = backupPathFor(filePath)
  let cache: AppSettings | undefined
  let mutationChain: Promise<unknown> = Promise.resolve()

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = mutationChain.then(task, task)
    mutationChain = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  async function load(): Promise<AppSettings> {
    if (cache) {
      return cache
    }
    try {
      cache = await readSettings(filePath)
    } catch (err) {
      if (isMissingFileError(err)) {
        cache = options.defaults
      } else {
        try {
          cache = await readSettings(backupPath)
        } catch {
          throw new AppError('FilesystemError', 'Failed to read settings.', describeError(err))
        }
      }
    }
    cache = await validateDirectory(cache)
    return cache
  }

  async function validateDirectory(settings: AppSettings): Promise<AppSettings> {
    if (!options.resolveDirectory) {
      return settings
    }
    try {
      return {
        ...settings,
        downloadDirectory: await options.resolveDirectory(settings.downloadDirectory, {
          allowMissing: true
        })
      }
    } catch {
      return { ...settings, downloadDirectory: options.defaults.downloadDirectory }
    }
  }

  async function readSettings(path: string): Promise<AppSettings> {
    const raw = await readFile(path, 'utf8')
    return { ...options.defaults, ...sanitizePersistedSettings(JSON.parse(raw)) }
  }

  async function write(settings: AppSettings): Promise<AppSettings> {
    try {
      await writeFileAtomic(filePath, JSON.stringify(settings, null, 2))
      cache = settings
      return settings
    } catch (err) {
      throw new AppError('FilesystemError', 'Failed to write settings.', describeError(err))
    }
  }

  function save(settings: AppSettings): Promise<AppSettings> {
    return enqueue(() => write(settings))
  }

  function updatePreferences(preferences: SettingsPreferences): Promise<AppSettings> {
    return enqueue(async () => {
      const current = await load()
      return write({
        ...current,
        notificationsEnabled: preferences.notificationsEnabled,
        concurrencyLimit: preferences.concurrencyLimit,
        theme: preferences.theme,
        language: preferences.language,
        direction: preferences.direction,
        proxy: preferences.proxy
      })
    })
  }

  function setDownloadDirectory(directory: string): Promise<AppSettings> {
    return enqueue(async () => {
      const current = await load()
      const resolved = options.resolveDirectory
        ? await options.resolveDirectory(directory)
        : directory
      return write({ ...current, downloadDirectory: resolved })
    })
  }

  return { load, save, updatePreferences, setDownloadDirectory }
}
