import type { Download, DownloadOptions } from '../../../shared/types/download'
import { AppError } from '../../utils/errors'
import type { DownloadMediaHandle, DownloadMediaOptions } from '../ytdlp/ytdlp-service'

export interface DownloadMediaMetadata {
  id: string
  title: string
  extension: string
}

export interface JobRegistryOptions {
  now?: () => number
}

/**
 * Owns the mutable state attached to download jobs: the records themselves,
 * their execution configuration and resolved media, process handles, and the
 * pause/cancel/retry bookkeeping. Nothing here schedules work or emits events.
 */
export interface JobRegistry {
  get(id: string): Download | undefined
  getOrThrow(id: string): Download
  has(id: string): boolean
  values(): IterableIterator<Download>
  entries(): IterableIterator<[string, Download]>
  set(download: Download): void
  update(id: string, changes: Partial<Download>): Download
  delete(id: string): void

  getConfig(id: string): DownloadOptions | undefined
  setConfig(id: string, config: DownloadOptions): void
  deleteConfig(id: string): void

  getMediaOptions(id: string): DownloadMediaOptions | undefined
  setMediaOptions(id: string, options: DownloadMediaOptions): void
  deleteMediaOptions(id: string): void

  getMediaMetadata(id: string): DownloadMediaMetadata | undefined
  setMediaMetadata(id: string, metadata: DownloadMediaMetadata): void
  deleteMediaMetadata(id: string): void

  getHandle(id: string): DownloadMediaHandle | undefined
  setHandle(id: string, handle: DownloadMediaHandle): void
  deleteHandle(id: string): void

  requestPause(id: string): void
  clearPause(id: string): void
  isPauseRequested(id: string): boolean

  requestCancel(id: string): void
  clearCancel(id: string): void
  isCancelRequested(id: string): boolean

  requestShutdown(id: string): void
  isShutdownRequested(id: string): boolean

  getTransientAttempts(id: string): number
  setTransientAttempts(id: string, attempts: number): void
  clearTransientAttempts(id?: string): void

  getRetryTimer(id: string): ReturnType<typeof setTimeout> | undefined
  setRetryTimer(id: string, timer: ReturnType<typeof setTimeout>): void
  deleteRetryTimer(id: string): void
  clearRetryTimers(): void

  /** Removes the job record, configuration, media state, and process handle. */
  forget(id: string): void
}

export function createJobRegistry(options: JobRegistryOptions = {}): JobRegistry {
  const now = options.now ?? (() => Date.now())
  const jobs = new Map<string, Download>()
  const configs = new Map<string, DownloadOptions>()
  const mediaOptionsById = new Map<string, DownloadMediaOptions>()
  const mediaMetadataById = new Map<string, DownloadMediaMetadata>()
  const handles = new Map<string, DownloadMediaHandle>()
  const pauseRequests = new Set<string>()
  const cancelRequests = new Set<string>()
  const shutdownRequests = new Set<string>()
  const transientAttempts = new Map<string, number>()
  const retryTimers = new Map<string, ReturnType<typeof setTimeout>>()

  return {
    get: (id) => jobs.get(id),

    getOrThrow(id) {
      const download = jobs.get(id)
      if (!download) {
        throw new AppError('DownloadError', 'The download was not found.')
      }
      return download
    },

    has: (id) => jobs.has(id),
    values: () => jobs.values(),
    entries: () => jobs.entries(),
    set: (download) => jobs.set(download.id, download),
    delete: (id) => jobs.delete(id),

    update(id, changes) {
      const download = jobs.get(id)
      if (!download) {
        throw new AppError('DownloadError', 'The download was not found.')
      }
      const updated: Download = { ...download, ...changes, updatedAt: now() }
      jobs.set(id, updated)
      return updated
    },

    getConfig: (id) => configs.get(id),
    setConfig: (id, config) => configs.set(id, config),
    deleteConfig: (id) => configs.delete(id),

    getMediaOptions: (id) => mediaOptionsById.get(id),
    setMediaOptions: (id, mediaOptions) => mediaOptionsById.set(id, mediaOptions),
    deleteMediaOptions: (id) => mediaOptionsById.delete(id),

    getMediaMetadata: (id) => mediaMetadataById.get(id),
    setMediaMetadata: (id, metadata) => mediaMetadataById.set(id, metadata),
    deleteMediaMetadata: (id) => mediaMetadataById.delete(id),

    getHandle: (id) => handles.get(id),
    setHandle: (id, handle) => handles.set(id, handle),
    deleteHandle: (id) => handles.delete(id),

    requestPause: (id) => pauseRequests.add(id),
    clearPause: (id) => pauseRequests.delete(id),
    isPauseRequested: (id) => pauseRequests.has(id),

    requestCancel: (id) => cancelRequests.add(id),
    clearCancel: (id) => cancelRequests.delete(id),
    isCancelRequested: (id) => cancelRequests.has(id),

    requestShutdown: (id) => shutdownRequests.add(id),
    isShutdownRequested: (id) => shutdownRequests.has(id),

    getTransientAttempts: (id) => transientAttempts.get(id) ?? 0,
    setTransientAttempts: (id, attempts) => transientAttempts.set(id, attempts),
    clearTransientAttempts(id) {
      if (id === undefined) {
        transientAttempts.clear()
      } else {
        transientAttempts.delete(id)
      }
    },

    getRetryTimer: (id) => retryTimers.get(id),
    setRetryTimer: (id, timer) => retryTimers.set(id, timer),
    deleteRetryTimer: (id) => retryTimers.delete(id),
    clearRetryTimers() {
      for (const timer of retryTimers.values()) {
        clearTimeout(timer)
      }
      retryTimers.clear()
    },

    forget(id) {
      jobs.delete(id)
      configs.delete(id)
      mediaOptionsById.delete(id)
      mediaMetadataById.delete(id)
      handles.delete(id)
    }
  }
}
