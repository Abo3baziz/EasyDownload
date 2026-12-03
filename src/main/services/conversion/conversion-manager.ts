import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, link, unlink } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import type { Conversion, ConversionStartOptions } from '../../../shared/types/conversion'
import { AppError, toAppError } from '../../utils/errors'
import type { FfmpegHandle, FfmpegService } from '../ffmpeg/ffmpeg-service'
import type { JsonStore } from '../history/json-store'

export interface ConversionManager {
  start(options: ConversionStartOptions): Promise<Conversion>
  cancel(id: string): Promise<Conversion>
  removeForInput(input: string): Promise<Conversion[]>
  hasActiveForInput(input: string): Promise<boolean>
  getLinkedInputs(): Promise<Set<string>>
  list(): Promise<Conversion[]>
  getKnownDirectories(): Promise<string[]>
  clearHistory(): Promise<Conversion[]>
  shutdown(): Promise<void>
  onUpdate(listener: (conversion: Conversion) => void): () => void
}

export interface ConversionManagerOptions {
  ffmpeg: FfmpegService
  statFile?: (path: string) => Promise<{ size: number; isFile: boolean } | undefined>
  history?: JsonStore<Conversion>
  now?: () => number
  generateId?: () => string
  fileExists?: (path: string) => boolean
  deleteFile?: (path: string) => Promise<void>
  maxConcurrent?: number
  /** Test seam: where FFmpeg writes before the final file is published. */
  tempPathFor?: (output: string) => string
  /** Test seam: atomically publish the temp file without overwriting. */
  publishFile?: (from: string, to: string) => Promise<void>
}

export function createConversionManager(options: ConversionManagerOptions): ConversionManager {
  const now = options.now ?? (() => Date.now())
  const generateId = options.generateId ?? (() => randomUUID())
  const conversions = new Map<string, Conversion>()
  const handles = new Map<string, FfmpegHandle>()
  const runPromises = new Map<string, Promise<void>>()
  const outputReservations = new Map<string, string>()
  const tempPathFor = options.tempPathFor ?? defaultTempPath
  const publishFile = options.publishFile ?? publishWithoutOverwrite
  const waiting: Array<{ conversion: Conversion; input: string; startOptions: ConversionStartOptions }> = []
  const listeners = new Set<(conversion: Conversion) => void>()
  let historyLoaded = false
  let historyLoadFailed = false
  let loadingHistory: Promise<void> | undefined
  let persistChain: Promise<boolean> = Promise.resolve(true)

  function emit(conversion: Conversion): void {
    for (const listener of listeners) {
      listener(conversion)
    }
  }

  function ensureLoaded(): Promise<void> {
    if (!options.history || historyLoaded) {
      return Promise.resolve()
    }
    if (!loadingHistory) {
      loadingHistory = options.history
        .load()
        .then((records) => {
          for (const record of records) {
            if (!conversions.has(record.id)) {
              conversions.set(record.id, record)
            }
          }
        })
        .catch((err) => {
          historyLoadFailed = true
          console.error('[conversions] Failed to load persisted history.', err)
        })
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
    const records = [...conversions.values()].filter(
      (conversion) => conversion.status === 'completed'
    )
    persistChain = persistChain
      .catch(() => false)
      .then(() => options.history!.save(records))
      .then(() => true)
      .catch(() => false)
    return persistChain
  }

  function update(id: string, changes: Partial<Conversion>): Conversion {
    const conversion = conversions.get(id)
    if (!conversion) {
      throw new AppError('ProcessingError', 'The conversion was not found.')
    }
    const updated: Conversion = { ...conversion, ...changes, updatedAt: now() }
    conversions.set(id, updated)
    emit(updated)
    if (updated.status === 'completed') {
      void persistHistory()
    }
    return updated
  }

  function getOrThrow(id: string): Conversion {
    const conversion = conversions.get(id)
    if (!conversion) {
      throw new AppError('ProcessingError', 'The conversion was not found.')
    }
    return conversion
  }

  async function readOutputFileSize(output: string): Promise<number | undefined> {
    if (!options.statFile) {
      return undefined
    }
    try {
      return (await options.statFile(output))?.size
    } catch {
      return undefined
    }
  }

  async function run(
    conversion: Conversion,
    input: string,
    startOptions: ConversionStartOptions
  ): Promise<void> {
    let tempOutput: string | undefined
    try {
      let finalOutput = await chooseAvailableOutput(
        conversion.id,
        conversion.output,
        input,
        startOptions
      )
      tempOutput = tempPathFor(finalOutput)
      const handle =
        startOptions.type === 'convert'
          ? options.ffmpeg.convert(
              {
                input,
                output: tempOutput,
                overwrite: false,
                videoCodec: startOptions.videoCodec,
                audioCodec: startOptions.audioCodec
              },
              { onProgress: (progress) => update(conversion.id, { progress, status: 'running' }) }
            )
          : options.ffmpeg.extractAudio(
              {
                input,
                output: tempOutput,
                overwrite: false,
                audioCodec: startOptions.audioCodec
              },
              { onProgress: (progress) => update(conversion.id, { progress, status: 'running' }) }
            )
      handles.set(conversion.id, handle)

      const result = await handle.result
      if (result.cancelled) {
        await deletePartialOutput(tempOutput)
        update(conversion.id, { status: 'cancelled' })
      } else {
        finalOutput = await chooseAvailableOutput(
          conversion.id,
          finalOutput,
          input,
          startOptions
        )
        await publishFile(tempOutput, finalOutput)
        const fileSize = await readOutputFileSize(finalOutput)
        update(conversion.id, {
          output: finalOutput,
          status: 'completed',
          progress: { processedMs: 0 },
          fileSize
        })
      }
    } catch (err) {
      if (tempOutput) {
        await deletePartialOutput(tempOutput)
      }
      update(conversion.id, { status: 'failed', error: toAppError(err).toPayload() })
    } finally {
      handles.delete(conversion.id)
      releaseOutput(conversion.id)
    }
  }

  async function chooseAvailableOutput(
    id: string,
    current: string,
    input: string,
    startOptions: ConversionStartOptions
  ): Promise<string> {
    if (!options.fileExists?.(current)) {
      return current
    }
    releaseOutput(id)
    const replacement = await resolveConversionOutputPath(input, startOptions, id)
    update(id, { output: replacement })
    return replacement
  }

  function releaseOutput(id: string): void {
    for (const [output, owner] of outputReservations) {
      if (owner === id) {
        outputReservations.delete(output)
      }
    }
  }

  function reservationKey(path: string): string {
    return process.platform === 'win32' ? path.toLowerCase() : path
  }

  async function deletePartialOutput(output: string): Promise<void> {
    if (!options.deleteFile) {
      return
    }
    try {
      await options.deleteFile(output)
    } catch {
      // Best-effort cleanup; a missing file is not an error.
    }
  }

  async function resolveConversionOutputPath(
    input: string,
    startOptions: ConversionStartOptions,
    reserveFor?: string
  ): Promise<string> {
    const candidate = buildConversionOutputPath(input, startOptions)
    let current = candidate
    let index = 1
    while (
      outputReservations.has(reservationKey(current)) ||
      (options.fileExists?.(current) ?? false)
    ) {
      index += 1
      current = withNumericSuffix(candidate, index)
    }
    if (reserveFor) {
      outputReservations.set(reservationKey(current), reserveFor)
    }
    return current
  }

  function resolveMaxConcurrent(): number {
    if (options.maxConcurrent === undefined) {
      return 1
    }
    return Number.isFinite(options.maxConcurrent) && options.maxConcurrent >= 1
      ? Math.floor(options.maxConcurrent)
      : 1
  }

  function activeCount(): number {
    let count = 0
    for (const conversion of conversions.values()) {
      if (conversion.status === 'running') {
        count += 1
      }
    }
    return count
  }

  function pump(): void {
    const limit = resolveMaxConcurrent()
    while (waiting.length > 0 && activeCount() < limit) {
      const next = waiting.shift()
      if (!next) {
        break
      }
      update(next.conversion.id, { status: 'running' })
      const runPromise = run(next.conversion, next.input, next.startOptions)
        .catch(() => undefined)
        .finally(() => {
          runPromises.delete(next.conversion.id)
          pump()
        })
      runPromises.set(next.conversion.id, runPromise)
    }
  }

  return {
    async start(startOptions: ConversionStartOptions): Promise<Conversion> {
      await ensureLoaded()
      const active = [...conversions.values()].find(
        (conversion) =>
          conversion.input === startOptions.input &&
          (conversion.status === 'running' || conversion.status === 'queued')
      )
      if (active) {
        throw new AppError(
          'ProcessingError',
          'A conversion for this file is already running. Wait for it to finish or cancel it first.'
        )
      }
      if (options.statFile) {
        const info = await options.statFile(startOptions.input).catch(() => undefined)
        if (!info) {
          throw new AppError('FilesystemError', 'The source file does not exist.')
        }
        if (!info.isFile) {
          throw new AppError('FilesystemError', 'The source path is not a regular file.')
        }
      }
      const id = generateId()
      const output = await resolveConversionOutputPath(startOptions.input, startOptions, id)
      const limit = resolveMaxConcurrent()
      const shouldQueue = activeCount() >= limit
      const conversion: Conversion = {
        id,
        type: startOptions.type,
        input: startOptions.input,
        output,
        status: shouldQueue ? 'queued' : 'running',
        progress: { processedMs: 0 },
        title: startOptions.title,
        thumbnail: startOptions.thumbnail,
        duration: startOptions.duration,
        createdAt: now(),
        updatedAt: now()
      }
      conversions.set(conversion.id, conversion)
      emit(conversion)
      if (shouldQueue) {
        waiting.push({ conversion, input: startOptions.input, startOptions })
        return conversion
      }
      const runPromise = run(conversion, startOptions.input, startOptions)
        .catch(() => undefined)
        .finally(() => {
          runPromises.delete(conversion.id)
          pump()
        })
      runPromises.set(conversion.id, runPromise)
      return conversion
    },

    async cancel(id: string): Promise<Conversion> {
      await ensureLoaded()
      const conversion = getOrThrow(id)
      if (conversion.status === 'queued') {
        const queueIndex = waiting.findIndex((item) => item.conversion.id === id)
        if (queueIndex >= 0) {
          waiting.splice(queueIndex, 1)
        }
        releaseOutput(id)
        return update(id, { status: 'cancelled' })
      }
      if (conversion.status !== 'running') {
        throw new AppError(
          'CancellationError',
          `Cannot cancel a conversion in state "${conversion.status}".`
        )
      }
      const handle = handles.get(id)
      if (handle) {
        handle.cancel()
      }
      return conversion
    },

    async hasActiveForInput(input: string): Promise<boolean> {
      await ensureLoaded()
      return [...conversions.values()].some(
        (conversion) =>
          conversion.input === input &&
          (conversion.status === 'running' || conversion.status === 'queued')
      )
    },

    async removeForInput(input: string): Promise<Conversion[]> {
      await ensureLoaded()
      const removed = [...conversions.values()].filter((conversion) => conversion.input === input)
      if (
        removed.some(
          (conversion) => conversion.status === 'running' || conversion.status === 'queued'
        )
      ) {
        throw new AppError('ProcessingError', 'Cannot delete a download while a conversion is running.')
      }
      if (removed.length === 0) {
        return []
      }

      for (const conversion of removed) {
        conversions.delete(conversion.id)
        releaseOutput(conversion.id)
      }

      if (!(await persistHistory())) {
        for (const conversion of removed) {
          conversions.set(conversion.id, conversion)
        }
        throw new AppError('FilesystemError', 'Failed to delete linked conversion history.')
      }

      return removed
    },

    async list(): Promise<Conversion[]> {
      await ensureLoaded()
      return [...conversions.values()]
    },

    async getLinkedInputs(): Promise<Set<string>> {
      await ensureLoaded()
      if (historyLoadFailed) {
        throw new AppError(
          'FilesystemError',
          'Conversion history could not be loaded, so linked downloads cannot be identified.'
        )
      }
      return new Set(
        [...conversions.values()]
          .map((conversion) => conversion.input)
          .filter((input): input is string => typeof input === 'string' && input.length > 0)
      )
    },

    async getKnownDirectories(): Promise<string[]> {
      await ensureLoaded()
      const directories = new Set<string>()
      for (const conversion of conversions.values()) {
        if (!isAbsolute(conversion.input) || !isAbsolute(conversion.output)) {
          continue
        }
        if (!options.statFile) {
          continue
        }
        const inputInfo = await options.statFile(conversion.input).catch(() => undefined)
        if (inputInfo?.isFile) {
          directories.add(dirname(conversion.input))
        }
        const outputInfo = await options.statFile(conversion.output).catch(() => undefined)
        if (outputInfo?.isFile) {
          directories.add(dirname(conversion.output))
        }
      }
      return [...directories]
    },

    async clearHistory(): Promise<Conversion[]> {
      await ensureLoaded()
      for (const [id, conversion] of conversions) {
        if (conversion.status === 'completed') {
          conversions.delete(id)
        }
      }
      await persistHistory()
      return [...conversions.values()]
    },

    async shutdown(): Promise<void> {
      await ensureLoaded()
      for (const handle of handles.values()) {
        handle.cancel()
      }
      while (waiting.length > 0) {
        const next = waiting.pop()
        if (next) {
          releaseOutput(next.conversion.id)
          update(next.conversion.id, { status: 'cancelled' })
        }
      }
      await Promise.allSettled([...runPromises.values()])
      await persistHistory()
    },

    onUpdate(listener: (conversion: Conversion) => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}

export function buildConversionOutputPath(
  input: string,
  options: Pick<ConversionStartOptions, 'type' | 'videoCodec' | 'audioCodec'>
): string {
  const extension = outputExtension(options)
  return buildPath(input, extension)
}

function outputExtension(
  options: Pick<ConversionStartOptions, 'type' | 'videoCodec' | 'audioCodec'>
): string {
  if (options.type === 'extractAudio') {
    switch (options.audioCodec ?? 'mp3') {
      case 'mp3':
        return 'mp3'
      case 'aac':
        return 'm4a'
      case 'opus':
        return 'opus'
      case 'flac':
        return 'flac'
      case 'vorbis':
        return 'ogg'
      case 'copy':
        return 'm4a'
    }
  }
  switch (options.videoCodec ?? 'copy') {
    case 'h264':
    case 'hevc':
      return 'mp4'
    case 'copy':
      return 'mkv'
  }
  return 'mp4'
}

function buildPath(input: string, extension: string): string {
  const dir = dirname(input)
  const base = basename(input, extname(input))
  const candidate = join(dir, `${base}.${extension}`)
  if (candidate.toLowerCase() === input.toLowerCase()) {
    return join(dir, `${base} [converted].${extension}`)
  }
  return candidate
}

export function withNumericSuffix(filePath: string, index: number): string {
  const dir = dirname(filePath)
  const extension = extname(filePath)
  const base = basename(filePath, extension)
  return join(dir, `${base} [${index}]${extension}`)
}

export function defaultTempPath(output: string): string {
  return join(dirname(output), `.ed-${randomUUID()}${extname(output)}`)
}

export async function publishWithoutOverwrite(from: string, to: string): Promise<void> {
  try {
    await link(from, to)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'EEXIST') {
      throw outputExistsError()
    }
    const fallbackCodes = new Set(['EPERM', 'EACCES', 'ENOTSUP', 'ENOSYS', 'EXDEV', 'EINVAL'])
    if (!code || !fallbackCodes.has(code)) {
      throw new AppError('FilesystemError', 'Failed to publish the converted file.', messageOf(err))
    }
    try {
      // COPYFILE_EXCL guarantees no overwrite on filesystems without hard links.
      await copyFile(from, to, constants.COPYFILE_EXCL)
    } catch (copyErr) {
      if ((copyErr as NodeJS.ErrnoException).code === 'EEXIST') {
        throw outputExistsError()
      }
      // COPYFILE_EXCL created the destination; remove any partial copy.
      await unlink(to).catch(() => undefined)
      throw new AppError(
        'FilesystemError',
        'Failed to publish the converted file.',
        messageOf(copyErr)
      )
    }
  }
  await unlink(from).catch(() => undefined)
}

function outputExistsError(): AppError {
  return new AppError('FilesystemError', 'The output file already exists.')
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
