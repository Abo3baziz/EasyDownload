import { randomUUID } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import type {
  Download,
  DownloadOptions,
  DownloadStatus,
  PlaylistDownloadOptions,
  PlaylistStartResult
} from '../../../shared/types/download'
import type { DependencyStatus } from '../../../shared/types/dependencies'
import type { ProxyConfig } from '../../../shared/utils/proxy'
import { normalizeUrl } from '../../../shared/utils/url'
import { AppError, toAppError } from '../../utils/errors'
import { sanitizeFilename, sanitizeYtDlpFilename } from '../../utils/filename'
import type { HistoryManager } from '../history/history-manager'
import { isPathWithin } from '../filesystem/file-manager'
import { buildResolution, isRealCodec, resolvePlaylistFormat } from '../media/normalize'
import { selectMergeSource } from './merge-format'
import type { DownloadTempLocations } from './download-temp'
import type {
  DownloadMediaHandle,
  DownloadMediaOptions,
  YtDlpService
} from '../ytdlp/ytdlp-service'
import { isTransientDownloadFailure, toDownloadError } from '../ytdlp/ytdlp-service'
import type { YtDlpMedia, YtDlpPlaylistEntry } from '../ytdlp/types'

export interface DownloadManager {
  create(options: DownloadOptions): Promise<Download>
  start(id: string): Promise<Download>
  pause(id: string): Promise<Download>
  resume(id: string): Promise<Download>
  cancel(id: string): Promise<Download>
  retry(id: string): Promise<Download>
  remove(id: string): Promise<Download | undefined>
  get(id: string): Promise<Download>
  list(): Promise<Download[]>
  getKnownDirectories(): Promise<string[]>
  clearQueue(): Promise<Download[]>
  clearHistory(): Promise<Download[]>
  downloadPlaylist(options: PlaylistDownloadOptions): Promise<PlaylistStartResult>
  cancelPlaylist(playlistId: string): Promise<void>
  shutdown(): Promise<void>
  onUpdate(listener: (download: Download) => void): () => void
  onDelete(listener: (download: Download) => void): () => void
}

export interface DownloadManagerOptions {
  ytDlp: YtDlpService
  checkFfmpeg?: () => Promise<Pick<DependencyStatus, 'available'>>
  history?: HistoryManager
  statFile?: (path: string) => Promise<{ size: number } | undefined>
  fileExists?: (path: string) => boolean
  fileExistsAsync?: (path: string) => Promise<boolean>
  listDirectory?: (path: string) => Promise<string[]>
  getConcurrencyLimit?: () => number | Promise<number>
  getProxy?: () => ProxyConfig | undefined | Promise<ProxyConfig | undefined>
  getRetryDelayMs?: (attempt: number) => number
  tempLocations?: DownloadTempLocations
  getProtectedHistoryInputs?: () => Promise<Set<string>>
  now?: () => number
  generateId?: () => string
}

const TERMINAL_STATUSES: DownloadStatus[] = ['completed', 'failed', 'cancelled']

const ACTIVE_STATUSES: Download['status'][] = ['inspecting', 'downloading', 'processing']

const MAX_TRANSIENT_RETRIES = 4

export const MAX_TERMINAL_HISTORY = 500

const DEFAULT_RETRY_DELAYS = [2_000, 4_000, 8_000, 16_000]

export function createDownloadManager(options: DownloadManagerOptions): DownloadManager {
  const now = options.now ?? (() => Date.now())
  const generateId = options.generateId ?? (() => randomUUID())
  const getRetryDelayMs =
    options.getRetryDelayMs ??
    ((attempt: number) =>
      DEFAULT_RETRY_DELAYS[Math.min(attempt - 1, DEFAULT_RETRY_DELAYS.length - 1)])
  const jobs = new Map<string, Download>()
  const configs = new Map<string, DownloadOptions>()
  const queue: string[] = []
  const activeIds = new Set<string>()
  const executionPromises = new Map<string, Promise<void>>()
  const handles = new Map<string, DownloadMediaHandle>()
  const mediaOptionsById = new Map<string, DownloadMediaOptions>()
  const mediaMetaById = new Map<string, { id: string; title: string; extension: string }>()
  const pauseRequests = new Set<string>()
  const cancelRequests = new Set<string>()
  const shutdownRequests = new Set<string>()
  const listeners = new Set<(download: Download) => void>()
  const deleteListeners = new Set<(download: Download) => void>()
  const transientAttempts = new Map<string, number>()
  const retryTimers = new Map<string, ReturnType<typeof setTimeout>>()
  let scheduleChain: Promise<void> = Promise.resolve()
  let historyLoaded = false
  let loadingHistory: Promise<void> | undefined
  let persistChain: Promise<boolean> = Promise.resolve(true)
  let suppressPersist = false

  function getOrThrow(id: string): Download {
    const download = jobs.get(id)
    if (!download) {
      throw new AppError('DownloadError', 'The download was not found.')
    }
    return download
  }

  function isTerminal(status: DownloadStatus): boolean {
    return TERMINAL_STATUSES.includes(status)
  }

  function isTerminalStatus(id: string): boolean {
    const download = jobs.get(id)
    return download !== undefined && isTerminal(download.status)
  }

  function ensureLoaded(): Promise<void> {
    if (!options.history || historyLoaded) {
      return Promise.resolve()
    }
    if (!loadingHistory) {
      loadingHistory = options.history
        .load()
        .then(async (records) => {
          for (const record of records) {
            if (!jobs.has(record.id)) {
              jobs.set(record.id, record)
            }
          }
          await backfillMissingDestinations()
          await options.tempLocations?.prune(
            [...jobs.values()]
              .filter((download) => download.tempRetained === true)
              .map((download) => download.id)
          )
          const historyCandidates = [...jobs.values()].filter(
            (download) => isTerminal(download.status) && !download.playlistId
          ).length
          if (historyCandidates > MAX_TERMINAL_HISTORY) {
            await persistHistory()
          }
        })
        .catch(() => undefined)
        .finally(() => {
          historyLoaded = true
        })
    }
    return loadingHistory
  }

  function persistHistory(): Promise<boolean> {
    if (!options.history) {
      return Promise.resolve(true)
    }
    persistChain = persistChain
      .catch(() => false)
      .then(async () => {
        const { records, pruned } = await collectHistoryRecords()
        await options.history!.save(records)
        await applyHistoryPrune(pruned)
        return true
      })
      .catch(() => false)
    return persistChain
  }

  async function collectHistoryRecords(): Promise<{
    records: Download[]
    pruned: Download[]
  }> {
    const terminal = [...jobs.values()].filter((download) => isTerminal(download.status))
    const candidates = terminal.filter((download) => !download.playlistId)
    if (candidates.length <= MAX_TERMINAL_HISTORY) {
      return { records: terminal, pruned: [] }
    }

    let protectedInputs = new Set<string>()
    if (options.getProtectedHistoryInputs) {
      try {
        protectedInputs = await options.getProtectedHistoryInputs()
      } catch {
        // If conversion metadata cannot be read, keep history intact rather
        // than risking deletion of records that may still be linked to it.
        return { records: terminal, pruned: [] }
      }
    }
    const protectedKeys = new Set([...protectedInputs].map(historyPathKey))

    const sorted = [...candidates].sort(
      (a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)
    )
    const keep = new Set(sorted.slice(0, MAX_TERMINAL_HISTORY).map((download) => download.id))
    for (const candidate of sorted.slice(MAX_TERMINAL_HISTORY)) {
      if (candidate.destination && protectedKeys.has(historyPathKey(candidate.destination))) {
        keep.add(candidate.id)
      }
    }
    return {
      // Playlist entries are retained as a complete run so the UI's
      // "X of Y completed" aggregate and per-entry rows stay accurate.
      records: terminal.filter((download) => download.playlistId || keep.has(download.id)),
      pruned: candidates.filter((download) => !keep.has(download.id))
    }
  }

  async function applyHistoryPrune(pruned: Download[]): Promise<void> {
    for (const candidate of pruned) {
      const current = jobs.get(candidate.id)
      if (
        !current ||
        !isTerminal(current.status) ||
        current.updatedAt !== candidate.updatedAt
      ) {
        continue
      }
      jobs.delete(current.id)
      configs.delete(current.id)
      mediaOptionsById.delete(current.id)
      mediaMetaById.delete(current.id)
      emitDelete(current)
      if (options.tempLocations) {
        await cleanupTemp(current.id)
      }
    }
  }

  async function pruneMissingFiles(): Promise<void> {
    if (!options.fileExists && !options.fileExistsAsync) {
      return
    }
    const exists = options.fileExistsAsync ?? (async (path: string) => !!options.fileExists?.(path))
    const missing: Download[] = []
    for (const download of jobs.values()) {
      if (download.status === 'completed' && download.destination) {
        if (!(await exists(download.destination))) {
          missing.push(download)
        }
      }
    }
    if (missing.length === 0) {
      return
    }

    let protectedKeys = new Set<string>()
    if (options.getProtectedHistoryInputs) {
      try {
        const inputs = await options.getProtectedHistoryInputs()
        protectedKeys = new Set([...inputs].map(historyPathKey))
      } catch {
        return
      }
    }

    const removed: Download[] = []
    for (const download of missing) {
      if (
        download.destination &&
        protectedKeys.has(historyPathKey(download.destination))
      ) {
        continue
      }
      jobs.delete(download.id)
      configs.delete(download.id)
      mediaOptionsById.delete(download.id)
      mediaMetaById.delete(download.id)
      removed.push(download)
    }
    if (removed.length > 0) {
      for (const download of removed) {
        emitDelete(download)
      }
      void persistHistory()
    }
  }

  function update(id: string, changes: Partial<Download>): Download {
    const download = getOrThrow(id)
    const updated: Download = { ...download, ...changes, updatedAt: now() }
    jobs.set(id, updated)
    emit(updated)
    if (isTerminal(updated.status) && !suppressPersist) {
      void persistHistory()
    }
    return updated
  }

  function emit(download: Download): void {
    for (const listener of listeners) {
      listener(download)
    }
  }

  function emitDelete(download: Download): void {
    for (const listener of deleteListeners) {
      listener(download)
    }
  }

  function clearTransientRetry(id: string): void {
    const timer = retryTimers.get(id)
    if (timer) {
      clearTimeout(timer)
      retryTimers.delete(id)
    }
    transientAttempts.delete(id)
  }

  function scheduleTransientRetry(id: string, attempts: number): void {
    update(id, {
      status: 'queued',
      progress: {},
      error: undefined,
      retryCount: attempts
    })
    const timer = setTimeout(() => {
      retryTimers.delete(id)
      const current = jobs.get(id)
      if (!current || cancelRequests.has(id) || pauseRequests.has(id)) {
        transientAttempts.delete(id)
        return
      }
      if (!queue.includes(id)) {
        queue.push(id)
      }
      schedule()
    }, getRetryDelayMs(attempts))
    retryTimers.set(id, timer)
  }

  async function cleanupFiles(destination: string | undefined): Promise<void> {
    if (!destination) {
      return
    }
    for (const candidate of [destination, `${destination}.part`, `${destination}.ytdl`]) {
      try {
        await unlink(candidate)
      } catch {
        // Best-effort cleanup; a missing file is not an error.
      }
    }
  }

  async function cleanupTemp(id: string): Promise<void> {
    if (!options.tempLocations) {
      return
    }
    try {
      await options.tempLocations.remove(id)
    } catch {
      // Best-effort cleanup; the next startup prune retries stale directories.
    }
  }

  async function resolveProxy(): Promise<ProxyConfig | undefined> {
    return options.getProxy ? options.getProxy() : undefined
  }

  async function resolveConcurrencyLimit(): Promise<number> {
    if (!options.getConcurrencyLimit) {
      return 1
    }
    try {
      const limit = await options.getConcurrencyLimit()
      return Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 1
    } catch {
      return 1
    }
  }

  function schedule(): void {
    scheduleChain = scheduleChain.then(executeNext).catch(() => undefined)
  }

  function canStartJob(id: string): boolean {
    const download = jobs.get(id)
    if (!download?.playlistId) {
      return true
    }
    return !hasActivePlaylistEntry(download.playlistId)
  }

  function hasActivePlaylistEntry(playlistId: string): boolean {
    for (const activeId of activeIds) {
      const download = jobs.get(activeId)
      if (download?.playlistId === playlistId) {
        return true
      }
    }
    return false
  }

  async function executeNext(): Promise<void> {
    const limit = await resolveConcurrencyLimit()
    while (queue.length > 0 && activeIds.size < limit) {
      const index = queue.findIndex((id) => !activeIds.has(id) && canStartJob(id))
      if (index === -1) {
        break
      }
      const id = queue.splice(index, 1)[0] as string
      activeIds.add(id)
      const execution = execute(id).catch(() => undefined)
      executionPromises.set(id, execution)
      void execution.finally(() => {
        executionPromises.delete(id)
        activeIds.delete(id)
        schedule()
      })
    }
  }

  async function execute(id: string): Promise<void> {
    const config = configs.get(id)
    if (!config) {
      update(id, {
        status: 'failed',
        error: { code: 'DownloadError', message: 'The download configuration is missing.' },
        retryCount: undefined
      })
      return
    }

    let proxy: ProxyConfig | undefined
    if (options.getProxy) {
      try {
        proxy = await resolveProxy()
      } catch {
        update(id, {
          status: 'failed',
          error: new AppError(
            'UnknownError',
            'The proxy settings could not be loaded. Check the settings and try again.'
          ).toPayload(),
          retryCount: undefined
        })
        return
      }
    }

    let mediaOptions = mediaOptionsById.get(id)
    if (!mediaOptions) {
      update(id, { status: 'inspecting', progress: {}, error: undefined })
      try {
        const media = proxy
          ? await options.ytDlp.inspect(config.url, { proxy })
          : await options.ytDlp.inspect(config.url)
        if (cancelRequests.has(id)) {
          await finishCancelled(id)
          return
        }
        if (pauseRequests.has(id)) {
          update(id, { status: 'paused' })
          return
        }
        let formatId = config.formatId
        if (!formatId) {
          const preset = config.preset
          if (!preset) {
            update(id, {
              status: 'failed',
              error: new AppError(
                'DownloadError',
                'The download is missing its format configuration.'
              ).toPayload(),
              retryCount: undefined
            })
            return
          }
          const resolved = resolvePlaylistFormat(media, preset)
          if (!resolved || !resolved.format_id) {
            update(id, {
              status: 'failed',
              error: new AppError(
                'DownloadError',
                `No format is available on this video for the "${preset}" quality.`
              ).toPayload(),
              retryCount: undefined
            })
            return
          }
          formatId = resolved.format_id
          configs.set(id, { ...config, formatId })
        }
        mediaOptions = buildDownloadMediaOptions(config, media, formatId)
        mediaOptionsById.set(id, mediaOptions)
        const format = (media.formats ?? []).find(
          (candidate) => candidate?.format_id === formatId
        )
        mediaMetaById.set(id, {
          id: media.id,
          title: media.title,
          extension: mediaOptions.mergeOutputFormat ?? format?.ext ?? 'mp4'
        })
        update(id, {
          formatId,
          title: media.title,
          thumbnail: media.thumbnail ?? undefined,
          duration: media.duration ?? undefined,
          ...formatMetadata(media, formatId),
          extension: mediaOptions.mergeOutputFormat ?? format?.ext,
          status: 'downloading'
        })
      } catch (err) {
        if (cancelRequests.has(id)) {
          await finishCancelled(id)
        } else if (!pauseRequests.has(id)) {
          const appError = toAppError(err)
          const attempts = transientAttempts.get(id) ?? 0
          if (appError.code === 'NetworkError' && attempts < MAX_TRANSIENT_RETRIES) {
            transientAttempts.set(id, attempts + 1)
            scheduleTransientRetry(id, attempts + 1)
          } else {
            transientAttempts.delete(id)
            update(id, { status: 'failed', error: appError.toPayload(), retryCount: undefined })
          }
        }
        return
      }
    } else {
      update(id, { status: 'downloading', error: undefined })
    }

    if (cancelRequests.has(id) || pauseRequests.has(id)) return

    if (mediaOptions.mergeAudio && options.checkFfmpeg) {
      let ffmpegAvailable = false
      try {
        const ffmpeg = await options.checkFfmpeg()
        ffmpegAvailable = ffmpeg.available
      } catch {
        ffmpegAvailable = false
      }
      if (cancelRequests.has(id)) {
        await finishCancelled(id)
        return
      }
      if (pauseRequests.has(id)) {
        pauseRequests.delete(id)
        update(id, { status: 'paused' })
        return
      }
      if (!ffmpegAvailable) {
        update(id, {
          status: 'failed',
          error: new AppError(
            'DependencyError',
            'FFmpeg is required to merge audio into this format, but it is not available.'
          ).toPayload(),
          retryCount: undefined,
          tempRetained: undefined
        })
        return
      }
    }

    if (options.tempLocations) {
      try {
        const tempDirectory = await options.tempLocations.prepare(id)
        mediaOptions = { ...mediaOptions, tempDirectory }
        mediaOptionsById.set(id, mediaOptions)
      } catch (err) {
        if (cancelRequests.has(id)) {
          await finishCancelled(id)
          return
        }
        if (pauseRequests.has(id)) {
          pauseRequests.delete(id)
          update(id, { status: 'paused' })
          return
        }
        update(id, {
          status: 'failed',
          error: toAppError(err).toPayload(),
          retryCount: undefined,
          tempRetained: undefined
        })
        return
      }
    }

    if (cancelRequests.has(id)) {
      await finishCancelled(id)
      return
    }
    if (pauseRequests.has(id)) {
      pauseRequests.delete(id)
      update(id, { status: 'paused' })
      return
    }

    const handle = options.ytDlp.startDownload(
      proxy ? { ...mediaOptions, proxy } : mediaOptions,
      {
        onProgress: (progress) => {
          if (cancelRequests.has(id) || pauseRequests.has(id) || isTerminalStatus(id)) return
          update(id, { progress, status: 'downloading', retryCount: undefined })
        },
        onPhase: (phase) => {
          if (cancelRequests.has(id) || pauseRequests.has(id) || isTerminalStatus(id)) return
          update(id, { status: phase === 'processing' ? 'processing' : 'downloading' })
        }
      }
    )
    handles.set(id, handle)

    try {
      const result = await handle.result
      if (result.cancelled || cancelRequests.has(id)) {
        await finishCancelled(id, result.destination)
      } else if (result.paused || pauseRequests.has(id)) {
        pauseRequests.delete(id)
        if (result.destination) {
          update(id, { destination: result.destination })
        }
      } else if (result.exitCode === 0) {
        const destination = result.destination ?? (await deriveCompletedDestination(id))
        const fileSize = await readFileSize(destination)
        transientAttempts.delete(id)
        update(id, {
          status: 'completed',
          progress: { percent: 100 },
          fileName: destination ? basename(destination) : undefined,
          destination,
          fileSize,
          retryCount: undefined,
          tempRetained: undefined
        })
        if (options.tempLocations) {
          await cleanupTemp(id)
        }
      } else {
        const error = toDownloadError(result).toPayload()
        const attempts = transientAttempts.get(id) ?? 0
        if (attempts < MAX_TRANSIENT_RETRIES && isTransientDownloadFailure(result)) {
          transientAttempts.set(id, attempts + 1)
          scheduleTransientRetry(id, attempts + 1)
        } else {
          transientAttempts.delete(id)
          update(id, {
            status: 'failed',
            error,
            retryCount: undefined,
            tempRetained: undefined
          })
          if (options.tempLocations) {
            await cleanupTemp(id)
          }
        }
      }
    } catch (err) {
      if (cancelRequests.has(id)) {
        await finishCancelled(id)
      } else if (pauseRequests.has(id)) {
        pauseRequests.delete(id)
      } else {
        update(id, {
          status: 'failed',
          error: toAppError(err).toPayload(),
          retryCount: undefined,
          tempRetained: undefined
        })
        if (options.tempLocations) {
          await cleanupTemp(id)
        }
      }
    } finally {
      handles.delete(id)
    }
  }

  async function finishCancelled(id: string, destination?: string): Promise<void> {
    if (!shutdownRequests.has(id)) {
      await cleanupFiles(destination)
      if (options.tempLocations) {
        await cleanupTemp(id)
      }
    }
    const status = getOrThrow(id).status
    if (status !== 'cancelled' && !isTerminal(status) && status !== 'queued') {
      update(id, {
        status: 'cancelled',
        progress: {},
        retryCount: undefined,
        tempRetained: undefined
      })
    }
  }

  async function readFileSize(path: string | undefined): Promise<number | undefined> {
    if (!path || !options.statFile) {
      return undefined
    }
    try {
      return (await options.statFile(path))?.size
    } catch {
      return undefined
    }
  }

  async function deriveCompletedDestination(id: string): Promise<string | undefined> {
    const meta = mediaMetaById.get(id)
    const config = configs.get(id)
    if (!meta || !config || !options.fileExists) {
      return undefined
    }
    const titles = new Set([meta.title, sanitizeYtDlpFilename(meta.title)])
    for (const title of titles) {
      const candidate = join(
        config.directory,
        `${title} [${meta.id}] [${config.formatId}].${meta.extension}`
      )
      if (options.fileExists(candidate)) {
        return candidate
      }
    }

    if (!options.listDirectory || !config.formatId) {
      return undefined
    }
    const match = await findMatchingFile(config.directory, config.formatId, meta.extension, {
      mediaId: meta.id
    })
    if (!match) {
      return undefined
    }
    const destination = join(config.directory, match.fileName)
    return options.fileExists(destination) ? destination : undefined
  }

  async function backfillMissingDestinations(): Promise<void> {
    if (!options.listDirectory || !options.fileExists) {
      return
    }
    let changed = false
    for (const download of jobs.values()) {
      if (download.status !== 'completed' || download.destination) {
        continue
      }
      if (!download.directory || !download.formatId || !download.extension) {
        continue
      }
      const match = await findMatchingFile(
        download.directory,
        download.formatId,
        download.extension,
        { title: download.title }
      )
      if (!match) {
        continue
      }
      const destination = join(download.directory, match.fileName)
      if (!options.fileExists(destination)) {
        continue
      }
      jobs.set(download.id, {
        ...download,
        destination,
        fileName: match.fileName,
        fileSize: match.fileSize
      })
      changed = true
    }
    if (changed) {
      void persistHistory()
    }
  }

  async function findMatchingFile(
    directory: string,
    formatId: string,
    extension: string,
    optionsPayload: { mediaId?: string; title?: string } = {}
  ): Promise<{ fileName: string; fileSize?: number } | undefined> {
    let names: string[]
    try {
      names = await options.listDirectory!(directory)
    } catch {
      return undefined
    }
    const suffix = `\\[${escapeRegExp(formatId)}\\][. ]*${escapeRegExp(extension)}$`

    let fileName: string | undefined
    if (optionsPayload.mediaId) {
      const ids = new Set([optionsPayload.mediaId, sanitizeYtDlpFilename(optionsPayload.mediaId)])
      const mediaIdPattern = [...ids].map(escapeRegExp).join('|')
      fileName = uniqueMatch(names, new RegExp(` \\[(?:${mediaIdPattern})\\] ${suffix}`))
    } else if (optionsPayload.title) {
      const titlePattern = titleVariants(optionsPayload.title).map(escapeRegExp).join('|')
      fileName = uniqueMatch(
        names,
        new RegExp(`^(?:${titlePattern}) \\[[^\\]]+\\] ${suffix}`)
      )
    } else {
      fileName = uniqueMatch(names, new RegExp(` \\[[^\\]]+\\] ${suffix}`))
    }

    if (!fileName) {
      return undefined
    }
    const fileSize = await readFileSize(join(directory, fileName))
    return { fileName, fileSize }
  }

  function configFromDownload(download: Download): DownloadOptions {
    if (!download.directory) {
      throw new AppError('DownloadError', 'The original download configuration is missing.')
    }
    const playlistFields = {
      playlistId: download.playlistId,
      playlistTitle: download.playlistTitle,
      playlistRunId: download.playlistRunId,
      playlistIndex: download.playlistIndex,
      playlistCount: download.playlistCount,
      playlistSkipped: download.playlistSkipped,
      preset: download.preset
    }
    if (download.formatId) {
      return {
        url: download.url,
        formatId: download.formatId,
        directory: download.directory,
        ...playlistFields
      }
    }
    if (download.preset) {
      return {
        url: download.url,
        directory: download.directory,
        ...playlistFields
      }
    }
    throw new AppError('DownloadError', 'The original download configuration is missing.')
  }

  function hasCompletedUrl(url: string): boolean {
    const normalized = normalizeUrl(url)
    return [...jobs.values()].some(
      (download) =>
        download.status === 'completed' && normalizeUrl(download.url) === normalized
    )
  }

  function hasActiveUrl(url: string): boolean {
    const normalized = normalizeUrl(url)
    return [...jobs.values()].some(
      (download) =>
        !isTerminal(download.status) && normalizeUrl(download.url) === normalized
    )
  }

  async function doCancel(id: string): Promise<Download> {
    clearTransientRetry(id)
    const download = getOrThrow(id)
    if (download.status === 'queued') {
      const index = queue.indexOf(id)
      if (index >= 0) {
        queue.splice(index, 1)
      }
      if (options.tempLocations) {
        await cleanupTemp(id)
      }
      return update(id, {
        status: 'cancelled',
        progress: {},
        retryCount: undefined,
        tempRetained: undefined
      })
    }
    if (download.status === 'paused') {
      cancelRequests.add(id)
      pauseRequests.delete(id)
      await finishCancelled(id, download.destination)
      return getOrThrow(id)
    }
    if (ACTIVE_STATUSES.includes(download.status)) {
      cancelRequests.add(id)
      pauseRequests.delete(id)
      const handle = handles.get(id)
      if (handle) {
        handle.cancel()
      }
      return update(id, { status: 'cancelled', progress: {}, retryCount: undefined })
    }
    throw new AppError(
      'CancellationError',
      `Cannot cancel a download in state "${download.status}".`
    )
  }

  return {
    async create(optionsPayload: DownloadOptions): Promise<Download> {
      await ensureLoaded()
      await pruneMissingFiles()
      const alreadyDownloaded = [...jobs.values()].some(
        (download) =>
          download.status === 'completed' &&
          download.formatId === optionsPayload.formatId &&
          normalizeUrl(download.url) === normalizeUrl(optionsPayload.url)
      )
      if (alreadyDownloaded) {
        throw new AppError(
          'DownloadError',
          'This video has already been downloaded in this format.'
        )
      }
      const alreadyActive = [...jobs.values()].some(
        (download) =>
          normalizeUrl(download.url) === normalizeUrl(optionsPayload.url) &&
          !isTerminal(download.status) &&
          (download.formatId === optionsPayload.formatId ||
            download.formatId === undefined ||
            optionsPayload.formatId === undefined)
      )
      if (alreadyActive) {
        throw new AppError(
          'DownloadError',
          'This video is already queued or downloading.'
        )
      }
      const download: Download = {
        id: generateId(),
        url: optionsPayload.url,
        formatId: optionsPayload.formatId,
        status: 'queued',
        progress: {},
        directory: optionsPayload.directory,
        createdAt: now(),
        updatedAt: now()
      }
      jobs.set(download.id, download)
      configs.set(download.id, optionsPayload)
      emit(download)
      return download
    },

    async start(id: string): Promise<Download> {
      await ensureLoaded()
      const download = getOrThrow(id)
      if (download.status !== 'queued') {
        throw new AppError('DownloadError', `Cannot start a download in state "${download.status}".`)
      }
      if (!queue.includes(id)) {
        queue.push(id)
      }
      schedule()
      return getOrThrow(id)
    },

    async pause(id: string): Promise<Download> {
      await ensureLoaded()
      const download = getOrThrow(id)
      if (!ACTIVE_STATUSES.includes(download.status)) {
        throw new AppError('DownloadError', `Cannot pause a download in state "${download.status}".`)
      }
      pauseRequests.add(id)
      handles.get(id)?.pause?.()
      return update(id, { status: 'paused' })
    },

    async resume(id: string): Promise<Download> {
      await ensureLoaded()
      const download = getOrThrow(id)
      if (download.status !== 'paused') {
        throw new AppError('DownloadError', `Cannot resume a download in state "${download.status}".`)
      }
      pauseRequests.delete(id)
      cancelRequests.delete(id)
      const existingOptions = mediaOptionsById.get(id)
      if (existingOptions) {
        mediaOptionsById.set(id, { ...existingOptions, resume: true })
      }
      update(id, { status: 'queued', error: undefined })
      if (!queue.includes(id)) {
        queue.push(id)
      }
      schedule()
      return getOrThrow(id)
    },

    async cancel(id: string): Promise<Download> {
      await ensureLoaded()
      return doCancel(id)
    },

    async retry(id: string): Promise<Download> {
      await ensureLoaded()
      const download = getOrThrow(id)
      if (download.status !== 'failed' && download.status !== 'cancelled') {
        throw new AppError(
          'DownloadError',
          `Cannot retry a download in state "${download.status}".`
        )
      }
      const config = configs.get(id) ?? configFromDownload(download)
      configs.set(id, config)
      cancelRequests.delete(id)
      pauseRequests.delete(id)
      clearTransientRetry(id)
      mediaOptionsById.delete(id)
      mediaMetaById.delete(id)
      update(id, {
        status: 'queued',
        progress: {},
        error: undefined,
        retryCount: undefined,
        tempRetained: undefined
      })
      if (!queue.includes(id)) {
        queue.push(id)
      }
      void persistHistory()
      schedule()
      return getOrThrow(id)
    },

    async downloadPlaylist(playlistOptions: PlaylistDownloadOptions): Promise<PlaylistStartResult> {
      await ensureLoaded()
      await pruneMissingFiles()
      const proxy = options.getProxy ? await resolveProxy() : undefined
      const raw = proxy
        ? await options.ytDlp.inspectFlat(playlistOptions.url, { proxy })
        : await options.ytDlp.inspectFlat(playlistOptions.url)
      const playlistId = raw.id
      const playlistTitle = raw.title
      const entries = normalizePlaylistEntries(raw.entries ?? [])
      if (entries.length === 0) {
        throw new AppError(
          'DownloadError',
          'This playlist does not contain any downloadable videos.'
        )
      }
      const playlistActive = [...jobs.values()].some(
        (download) => download.playlistId === playlistId && !isTerminal(download.status)
      )
      if (playlistActive) {
        throw new AppError(
          'DownloadError',
          'This playlist is already being downloaded. Wait for it to finish or cancel it first.'
        )
      }
      const playlistDirectory = join(
        playlistOptions.directory,
        sanitizeFolderName(`${playlistTitle} [${playlistId}]`)
      )

      let skipped = 0
      let skippedActive = 0
      const seenUrls = new Map<string, 'completed' | 'active' | 'candidate'>()
      const candidates: Array<{ entry: (typeof entries)[number]; index: number }> = []
      for (const [index, entry] of entries.entries()) {
        const normalizedUrl = normalizeUrl(entry.url)
        const prior = seenUrls.get(normalizedUrl)
        if (prior === 'active') {
          // The same in-progress video appears again; do not count it as done.
          continue
        }
        if (prior) {
          skipped += 1
          continue
        }
        if (hasCompletedUrl(entry.url)) {
          seenUrls.set(normalizedUrl, 'completed')
          skipped += 1
          continue
        }
        if (hasActiveUrl(entry.url)) {
          seenUrls.set(normalizedUrl, 'active')
          skippedActive += 1
          continue
        }
        seenUrls.set(normalizedUrl, 'candidate')
        candidates.push({ entry, index })
      }

      const playlistRunId = randomUUID()
      const playlistCount = entries.length - skippedActive
      for (const { entry, index } of candidates) {
        const playlistIndex = index + 1
        const download: Download = {
          id: generateId(),
          url: entry.url,
          title: entry.title,
          status: 'queued',
          progress: {},
          directory: playlistDirectory,
          thumbnail: entry.thumbnail,
          duration: entry.duration,
          playlistId,
          playlistTitle,
          playlistRunId,
          playlistIndex,
          playlistCount,
          playlistSkipped: skipped,
          preset: playlistOptions.preset,
          createdAt: now(),
          updatedAt: now()
        }
        jobs.set(download.id, download)
        configs.set(download.id, {
          url: entry.url,
          directory: playlistDirectory,
          playlistId,
          playlistTitle,
          playlistRunId,
          playlistIndex,
          playlistCount,
          playlistSkipped: skipped,
          preset: playlistOptions.preset
        })
        emit(download)
        queue.push(download.id)
      }
      schedule()
      return {
        playlistId,
        created: candidates.length,
        skipped,
        ...(skippedActive > 0 ? { skippedActive } : {})
      }
    },

    async cancelPlaylist(playlistId: string): Promise<void> {
      await ensureLoaded()
      const targets = [...jobs.values()]
        .filter((download) => download.playlistId === playlistId)
        .map((download) => download.id)
      await Promise.allSettled(targets.map((id) => doCancel(id)))
    },

    async remove(id: string): Promise<Download | undefined> {
      await ensureLoaded()
      let download = jobs.get(id)
      if (!download) {
        return undefined
      }
      if (!isTerminal(download.status)) {
        throw new AppError(
          'DownloadError',
          `Cannot delete a download in state "${download.status}".`
        )
      }

      const execution = executionPromises.get(id)
      if (execution) {
        await execution
        download = jobs.get(id)
        if (!download) {
          return undefined
        }
        if (!isTerminal(download.status)) {
          throw new AppError(
            'DownloadError',
            `Cannot delete a download in state "${download.status}".`
          )
        }
      }

      const config = configs.get(id)
      const mediaOptions = mediaOptionsById.get(id)
      const wasPaused = pauseRequests.delete(id)
      const wasCancelled = cancelRequests.delete(id)
      clearTransientRetry(id)
      const queueIndex = queue.indexOf(id)

      jobs.delete(id)
      configs.delete(id)
      mediaOptionsById.delete(id)
      mediaMetaById.delete(id)
      handles.delete(id)
      if (queueIndex >= 0) {
        queue.splice(queueIndex, 1)
      }

      if (!(await persistHistory())) {
        jobs.set(id, download)
        if (config) {
          configs.set(id, config)
        }
        if (mediaOptions) {
          mediaOptionsById.set(id, mediaOptions)
        }
        if (wasPaused) {
          pauseRequests.add(id)
        }
        if (wasCancelled) {
          cancelRequests.add(id)
        }
        if (queueIndex >= 0) {
          queue.splice(queueIndex, 0, id)
        }
        throw new AppError('FilesystemError', 'Failed to delete the download history entry.')
      }

      await cleanupTemp(id)
      emitDelete(download)
      return download
    },

    async get(id: string): Promise<Download> {
      await ensureLoaded()
      return getOrThrow(id)
    },

    async list(): Promise<Download[]> {
      await ensureLoaded()
      await pruneMissingFiles()
      return [...jobs.values()]
    },

    async getKnownDirectories(): Promise<string[]> {
      await ensureLoaded()
      const directories = new Set<string>()
      for (const download of jobs.values()) {
        if (
          download.status !== 'completed' ||
          !download.directory ||
          !download.destination ||
          !isAbsolute(download.directory) ||
          !isAbsolute(download.destination) ||
          download.destination === download.directory ||
          !isPathWithin(download.directory, download.destination)
        ) {
          continue
        }
        if (options.fileExists && !options.fileExists(download.destination)) {
          continue
        }
        directories.add(dirname(download.destination))
      }
      return [...directories]
    },

    async clearQueue(): Promise<Download[]> {
      await ensureLoaded()
      const targets = [...jobs.values()]
        .filter((download) => download.status === 'queued')
        .map((download) => download.id)
      if (targets.length === 0) {
        return [...jobs.values()]
      }
      suppressPersist = true
      try {
        await Promise.allSettled(targets.map((id) => doCancel(id)))
      } finally {
        suppressPersist = false
      }
      await persistHistory()
      return [...jobs.values()]
    },

    async clearHistory(): Promise<Download[]> {
      await ensureLoaded()
      const cleared: string[] = []
      for (const [id, download] of jobs) {
        if (isTerminal(download.status)) {
          jobs.delete(id)
          cleared.push(id)
        }
      }
      await persistHistory()
      await Promise.allSettled(cleared.map((id) => cleanupTemp(id)))
      return [...jobs.values()]
    },

    async shutdown(): Promise<void> {
      await ensureLoaded()
      for (const timer of retryTimers.values()) {
        clearTimeout(timer)
      }
      retryTimers.clear()
      transientAttempts.clear()
      const preserveTemp = new Set<string>(
        [...jobs.values()]
          .filter((download) => download.tempRetained === true)
          .map((download) => download.id)
      )
      for (const [id, download] of [...jobs]) {
        if (download.status === 'queued') {
          const index = queue.indexOf(id)
          if (index >= 0) {
            queue.splice(index, 1)
          }
          update(id, { status: 'cancelled', progress: {}, retryCount: undefined })
          continue
        }
        if (download.status === 'paused') {
          // A paused job may still have a live inspection. Cancel it so the
          // download cannot start during quit, but keep partial files for Retry.
          shutdownRequests.add(id)
          preserveTemp.add(id)
          pauseRequests.delete(id)
          cancelRequests.add(id)
          handles.get(id)?.cancel()
          update(id, {
            status: 'cancelled',
            progress: {},
            retryCount: undefined,
            tempRetained: true
          })
          continue
        }
        if (!ACTIVE_STATUSES.includes(download.status)) {
          continue
        }
        cancelRequests.add(id)
        pauseRequests.delete(id)
        handles.get(id)?.cancel()
        update(id, { status: 'cancelled', progress: {} })
      }
      await Promise.allSettled([...executionPromises.values()])
      // An inspection failure may have scheduled a retry while settling.
      for (const timer of retryTimers.values()) {
        clearTimeout(timer)
      }
      retryTimers.clear()
      transientAttempts.clear()
      await Promise.allSettled(
        [...jobs.values()]
          .filter((download) => !preserveTemp.has(download.id))
          .map((download) => cleanupTemp(download.id))
      )
      await persistHistory()
    },

    onUpdate(listener: (download: Download) => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    onDelete(listener: (download: Download) => void): () => void {
      deleteListeners.add(listener)
      return () => {
        deleteListeners.delete(listener)
      }
    }
  }
}

function historyPathKey(path: string): string {
  const resolved = resolve(path)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function buildDownloadMediaOptions(
  config: DownloadOptions,
  media: YtDlpMedia,
  formatId: string
): DownloadMediaOptions {
  const optionsPayload: DownloadMediaOptions = {
    url: config.url,
    formatId,
    directory: config.directory
  }
  const format = (media.formats ?? []).find(
    (candidate) => candidate?.format_id === formatId
  )
  if (format && isRealCodec(format.vcodec) && !isRealCodec(format.acodec)) {
    const merge = selectMergeSource(media, format)
    optionsPayload.mergeAudio = true
    if (merge.audioFormatId) {
      optionsPayload.audioFormatId = merge.audioFormatId
    }
    optionsPayload.mergeOutputFormat = merge.outputFormat
  }
  return optionsPayload
}

function formatMetadata(
  media: YtDlpMedia,
  formatId: string
): Pick<
  Download,
  'resolution' | 'extension' | 'videoCodec' | 'audioCodec' | 'fps'
> {
  const format = (media.formats ?? []).find(
    (candidate) => candidate?.format_id === formatId
  )
  if (!format) {
    return {
      resolution: undefined,
      extension: undefined,
      videoCodec: undefined,
      audioCodec: undefined,
      fps: undefined
    }
  }
  return {
    resolution: buildResolution(format),
    extension: format.ext,
    videoCodec: isRealCodec(format.vcodec) ? format.vcodec : undefined,
    audioCodec: isRealCodec(format.acodec) ? format.acodec : undefined,
    fps: format.fps ?? undefined
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizePlaylistEntries(entries: Array<YtDlpPlaylistEntry | null>): Array<{
  url: string
  title: string
  duration?: number
  thumbnail?: string
}> {
  return entries.flatMap((entry) => {
    if (!entry?.url) {
      return []
    }
    return [
      {
        url: entry.url,
        title: entry.title ?? entry.id ?? 'Untitled',
        duration: entry.duration ?? undefined,
        thumbnail: entry.thumbnails?.find((t) => t.url)?.url ?? undefined
      }
    ]
  })
}

function uniqueMatch(names: string[], pattern: RegExp): string | undefined {
  const matches = names.filter((name) => pattern.test(name))
  return matches.length === 1 ? matches[0] : undefined
}

function titleVariants(title: string): string[] {
  return [...new Set([title, sanitizeYtDlpFilename(title), sanitizeFilename(title)])]
}

function sanitizeFolderName(value: string): string {
  const cleaned = value
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/[\s.]+$/g, '')
    .trim()
    .slice(0, 100)
  return cleaned.length > 0 ? cleaned : 'Playlist'
}

