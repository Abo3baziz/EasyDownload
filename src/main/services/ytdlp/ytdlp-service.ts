import type { DownloadProgress } from '../../../shared/types/download'
import { formatProxyUrl, redactProxyCredentials } from '../../../shared/utils/proxy'
import type { ProxyConfig } from '../../../shared/utils/proxy'
import { AppError } from '../../utils/errors'
import type { ProcessManager, ProcessResult } from '../process/process-manager'
import type { YtDlpMedia } from './types'

export interface YtDlpService {
  inspect(url: string, options?: { proxy?: ProxyConfig }): Promise<YtDlpMedia>
  inspectFlat(url: string, options?: { proxy?: ProxyConfig }): Promise<YtDlpMedia>
  startDownload(
    options: DownloadMediaOptions,
    callbacks?: YtDlpDownloadCallbacks
  ): DownloadMediaHandle
}

export interface YtDlpServiceOptions {
  processes: ProcessManager
  ytDlpCommand?: string
  ffmpegLocation?: string
  timeoutMs?: number
}

export interface DownloadMediaOptions {
  url: string
  formatId: string
  directory: string
  mergeAudio?: boolean
  audioFormatId?: string
  mergeOutputFormat?: string
  tempDirectory?: string
  resume?: boolean
  proxy?: ProxyConfig
}

export type DownloadPhase = 'downloading' | 'processing'

export interface YtDlpDownloadCallbacks {
  onProgress?: (progress: DownloadProgress) => void
  onPhase?: (phase: DownloadPhase) => void
}

export interface DownloadMediaResult {
  exitCode: number | null
  stdout: string
  stderr: string
  cancelled: boolean
  paused?: boolean
  destination?: string
}

export interface DownloadMediaHandle {
  result: Promise<DownloadMediaResult>
  pause?: () => void
  cancel(): void
}

const DEFAULT_TIMEOUT_MS = 60_000

export function buildInspectArgs(url: string, proxy?: ProxyConfig): readonly string[] {
  return [
    '--dump-json',
    '--no-playlist',
    '--skip-download',
    '--no-warnings',
    '--encoding',
    'utf-8',
    ...buildProxyArgs(proxy),
    url
  ]
}

export function buildPlaylistInspectArgs(
  url: string,
  proxy?: ProxyConfig
): readonly string[] {
  return [
    '--dump-single-json',
    '--flat-playlist',
    '--skip-download',
    '--no-warnings',
    '--no-call-home',
    '--encoding',
    'utf-8',
    ...buildProxyArgs(proxy),
    url
  ]
}

function buildProxyArgs(proxy: ProxyConfig | undefined): readonly string[] {
  if (!proxy) {
    return []
  }
  const proxyUrl = formatProxyUrl(proxy)
  return proxyUrl ? ['--proxy', proxyUrl] : []
}

export function buildDownloadArgs(
  url: string,
  formatId: string,
  directory: string,
  options: {
    merge?: { outputFormat?: string; audioFormatId?: string }
    ffmpegLocation?: string
    tempDirectory?: string
    resume?: boolean
    proxy?: ProxyConfig
  } = {}
): readonly string[] {
  const audioSelector = options.merge?.audioFormatId ?? 'bestaudio'
  const formatSelector = options.merge ? `${formatId}+${audioSelector}` : formatId
  const args = [
    '--newline',
    '--no-playlist',
    '--progress',
    '--encoding',
    'utf-8',
    ...buildProxyArgs(options.proxy),
    '-f',
    formatSelector,
    '-o',
    `%(title)s [%(id)s] [${escapeTemplateLiteral(formatId)}].%(ext)s`
  ]
  if (options.tempDirectory) {
    args.push('--paths', `temp:${options.tempDirectory}`)
  }
  args.push('--paths', `home:${directory}`, '--print', 'after_move:filepath')
  if (options.resume) {
    args.unshift('--continue')
  }
  if (options.merge?.outputFormat) {
    args.push('--merge-output-format', options.merge.outputFormat)
  }
  if (options.ffmpegLocation) {
    args.push('--ffmpeg-location', options.ffmpegLocation)
  }
  args.push(url)
  return args
}

export function createYtDlpService(options: YtDlpServiceOptions): YtDlpService {
  const ytDlpCommand = options.ytDlpCommand ?? 'yt-dlp'
  const ffmpegLocation = options.ffmpegLocation
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function runInspection(
    url: string,
    inspectionOptions: { proxy?: ProxyConfig } | undefined,
    buildArgs: (url: string, proxy?: ProxyConfig) => readonly string[],
    parse: (stdout: string) => YtDlpMedia = parseInspectionOutput
  ): Promise<YtDlpMedia> {
    let result: ProcessResult
    try {
      result = await options.processes.runToCompletion(ytDlpCommand, {
        args: buildArgs(url, inspectionOptions?.proxy),
        timeoutMs
      })
    } catch (err) {
      const message = redactProxyCredentials(err instanceof Error ? err.message : String(err))
      if (/ENOENT/.test(message)) {
        throw new AppError('DependencyError', 'yt-dlp is not available.')
      }
      throw new AppError('ProcessError', `Failed to launch yt-dlp: ${message}`)
    }

    if (result.timedOut) {
      throw new AppError('NetworkError', 'yt-dlp inspection timed out.')
    }
    if (result.exitCode !== 0) {
      throw toInspectionError(result)
    }

    return parse(result.stdout)
  }

  return {
    async inspect(url: string, inspectionOptions?: { proxy?: ProxyConfig }): Promise<YtDlpMedia> {
      return runInspection(url, inspectionOptions, buildInspectArgs)
    },

    async inspectFlat(
      url: string,
      inspectionOptions?: { proxy?: ProxyConfig }
    ): Promise<YtDlpMedia> {
      return runInspection(
        url,
        inspectionOptions,
        buildPlaylistInspectArgs,
        parsePlaylistOutput
      )
    },

    startDownload(
      downloadOptions: DownloadMediaOptions,
      callbacks?: YtDlpDownloadCallbacks
    ): DownloadMediaHandle {
      let cancelled = false
      let paused = false
      let destination: string | undefined
      let streamDestination: string | undefined
      let streamIndex = 0
      let previousStreamPercent: number | undefined
      let firstStreamSkipped = false

      const started = options.processes.startStreaming(ytDlpCommand, {
        args: buildDownloadArgs(
          downloadOptions.url,
          downloadOptions.formatId,
          downloadOptions.directory,
          {
            merge: downloadOptions.mergeAudio
              ? {
                  outputFormat: downloadOptions.mergeOutputFormat,
                  audioFormatId: downloadOptions.audioFormatId
                }
              : undefined,
            ffmpegLocation,
            tempDirectory: downloadOptions.tempDirectory,
            resume: downloadOptions.resume,
            proxy: downloadOptions.proxy
          }
        ),
        onStdout: (line) => handleLine(line, 'stdout'),
        onStderr: (line) => handleLine(line, 'stderr')
      })

      function handleLine(line: string, source: 'stdout' | 'stderr'): void {
        const trimmed = line.trim()
        const destinationMatch = /^\[download\] Destination: (.+)$/i.exec(trimmed)
        if (destinationMatch) {
          const nextDestination = destinationMatch[1].trim()
          if (
            downloadOptions.mergeAudio &&
            streamDestination &&
            nextDestination !== streamDestination
          ) {
            streamIndex = 1
          }
          streamDestination = nextDestination
          destination = nextDestination
        }
        const mergerMatch = /^\[merger\] Merging formats into "(.+)"$/i.exec(trimmed)
        if (mergerMatch) {
          destination = mergerMatch[1].trim()
        }
        if (source === 'stdout' && isAbsolutePathLine(trimmed)) {
          destination = trimmed
        }
        const progress = parseProgressLine(line)
        if (progress) {
          if (downloadOptions.mergeAudio && progress.percent !== undefined) {
            const streamPercent = progress.percent
            if (streamIndex === 0 && previousStreamPercent === undefined && streamPercent >= 99) {
              firstStreamSkipped = true
            }
            if (
              streamIndex === 0 &&
              previousStreamPercent !== undefined &&
              previousStreamPercent >= 99 &&
              (streamPercent < 95 ||
                (firstStreamSkipped && streamPercent < previousStreamPercent))
            ) {
              streamIndex = 1
            }
            previousStreamPercent = streamPercent
            progress.percent = firstStreamSkipped
              ? streamIndex === 0
                ? 0
                : streamPercent
              : (streamIndex * 100 + streamPercent) / 2
            if (firstStreamSkipped && streamIndex === 0) {
              delete progress.downloadedBytes
              delete progress.totalBytes
            }
          }
          callbacks?.onPhase?.('downloading')
          callbacks?.onProgress?.(progress)
          return
        }
        if (isProcessingLine(line)) {
          callbacks?.onPhase?.('processing')
        }
      }

      const result = started.result
        .then((processResult): DownloadMediaResult => {
          return {
            exitCode: processResult.exitCode,
            stdout: processResult.stdout,
            stderr: processResult.stderr,
            cancelled,
            paused,
            destination
          }
        })
        .catch((err: unknown) => {
          const message = redactProxyCredentials(
            err instanceof Error ? err.message : String(err)
          )
          if (/ENOENT/.test(message)) {
            throw new AppError('DependencyError', 'yt-dlp is not available.')
          }
          throw new AppError('ProcessError', `Failed to launch yt-dlp: ${message}`)
        })

      return {
        result,
        pause: () => {
          paused = true
          started.kill()
        },
        cancel: () => {
          cancelled = true
          started.kill()
        }
      }
    }
  }
}

export function toInspectionError(result: ProcessResult): AppError {
  const output = errorOutput(result)
  const detail = extractErrorLine(result.stderr)
  if (/unsupported url/i.test(output)) {
    return new AppError('UnsupportedMediaError', 'The provided URL is not supported by yt-dlp.')
  }
  if (/requested format is not available/i.test(output)) {
    return new AppError(
      'DownloadError',
      'The media information could not be inspected in the requested format.',
      detail
    )
  }
  if (PROXY_FAILURE_PATTERNS.test(output)) {
    return new AppError(
      'NetworkError',
      'Could not connect to the configured proxy. Check the proxy settings and try again.',
      detail
    )
  }
  if (PERMANENT_FAILURE_PATTERNS.test(output)) {
    return new AppError(
      'DownloadError',
      'The media is unavailable, private, geo-restricted, or requires authentication.',
      detail
    )
  }
  if (TRANSIENT_FAILURE_PATTERNS.test(output)) {
    return new AppError(
      'NetworkError',
      'yt-dlp could not fetch media information. The network request failed.',
      detail
    )
  }
  if (
    /unable to (download|fetch|extract)|network|connection|timed out|http error|\b403\b|\b404\b/i.test(
      output
    )
  ) {
    return new AppError(
      'DownloadError',
      'yt-dlp could not fetch media information. The video may be unavailable.',
      detail
    )
  }
  return new AppError('ProcessError', detail ?? `yt-dlp exited with code ${result.exitCode}.`)
}

export function toDownloadError(
  result: Pick<ProcessResult, 'exitCode' | 'stdout' | 'stderr'>
): AppError {
  const output = errorOutput(result)
  const detail = extractErrorLine(result.stderr)
  if (/unsupported url/i.test(output)) {
    return new AppError('UnsupportedMediaError', 'The provided URL is not supported by yt-dlp.')
  }
  if (/requested format is not available/i.test(output)) {
    return new AppError(
      'DownloadError',
      'The selected format is no longer available for this video. Inspect the URL again and choose another format.',
      detail
    )
  }
  if (PROXY_FAILURE_PATTERNS.test(output)) {
    return new AppError(
      'NetworkError',
      'Could not connect to the configured proxy. Check the proxy settings and try again.',
      detail
    )
  }
  if (FILESYSTEM_FAILURE_PATTERNS.test(output)) {
    return new AppError('FilesystemError', 'yt-dlp could not write the downloaded file.', detail)
  }
  if (PERMANENT_FAILURE_PATTERNS.test(output)) {
    return new AppError(
      'DownloadError',
      'The media is unavailable, private, geo-restricted, or requires authentication.',
      detail
    )
  }
  if (
    /unable to (download|fetch|extract)|network|connection|timed out|http error|\b403\b|\b404\b|geo[- ]?restricted|video (is )?unavailable/i.test(
      output
    )
  ) {
    return new AppError(
      'NetworkError',
      'yt-dlp could not complete the download. The video may be unavailable or the network request failed.',
      detail
    )
  }
  if (/ffmpeg|postprocess|merger|video conver|extract audio|unable to fix/i.test(output)) {
    return new AppError(
      'ProcessingError',
      'yt-dlp could not process the downloaded media after downloading.',
      detail
    )
  }
  return new AppError('ProcessError', detail ?? `yt-dlp exited with code ${result.exitCode}.`)
}

const PERMANENT_FAILURE_PATTERNS =
  /geo[- ]?restricted|not available in (your|this) country|copyright claim|video (is )?unavailable|this video is not available|private video|sign in to confirm|confirm you'?re not a bot|removed by the uploader|no longer available|took down|members only|premium only|\b404\b|\b410\b/i

const TRANSIENT_FAILURE_PATTERNS =
  /HTTP Error (403|429|5\d\d)|\b429\b|too many requests|rate[- ]?limit|connection (reset|closed|refused|aborted|timed out)|timed out|read timed out|unable to download video data|unable to (fetch|extract) (data|media|webpage): (HTTP )?error|network is unreachable|getaddrinfo|name resolution|temporary failure in name resolution|name or service not known|eof occurred|tls handshake|handshake|ssl.*(reset|eof)|errno (11001|10054|10060)\b/i

const PROXY_FAILURE_PATTERNS =
  /proxy\s*(error|authentication required)|unable to connect to (the )?proxy|cannot connect to (the )?proxy|could not connect to (the )?proxy|tunnel connection failed|proxying failed|failed to establish (a )?proxy/i

const FILESYSTEM_FAILURE_PATTERNS =
  /no space|disk full|no disk|permission|access denied|read-only file system|unable to write|error writing|destination (directory|folder|path)|invalid destination|no such file or directory|filename too long|errno (2|13|22|28|36)\b|winerror (3|5|112|123|206)\b/i

export function isTransientDownloadFailure(
  result: Pick<ProcessResult, 'stdout' | 'stderr'>
): boolean {
  const output = errorOutput(result)
  if (
    PERMANENT_FAILURE_PATTERNS.test(output) ||
    FILESYSTEM_FAILURE_PATTERNS.test(output) ||
    PROXY_FAILURE_PATTERNS.test(output)
  ) {
    return false
  }
  return TRANSIENT_FAILURE_PATTERNS.test(output)
}

/**
 * Error diagnostics from yt-dlp are on stderr. Use stderr when it contains an
 * ERROR line; otherwise fall back to stdout with progress/post-processing lines
 * removed, so a video title in a Destination line cannot be mistaken for an
 * error.
 */
function errorOutput(result: Pick<ProcessResult, 'stdout' | 'stderr'>): string {
  if (/^ERROR:/im.test(result.stderr)) {
    return result.stderr
  }
  const stdout = result.stdout
    .split(/\r?\n/)
    .filter(
      (line) =>
        !/^\s*\[(download|merger|videoconvertor|extractaudio|embedthumbnail|fixup|metadata|sponsorblock)\]/i.test(
          line
        )
    )
    .join('\n')
  return `${stdout}\n${result.stderr}`
}

const SIZE_UNITS: Record<string, number> = {
  b: 1,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4,
  kb: 1_000,
  mb: 1_000_000,
  gb: 1_000_000_000,
  tb: 1_000_000_000_000
}

export function parseSize(value: string): number | undefined {
  const match = /^([\d.]+)\s*(b|kib|mib|gib|tib|kb|mb|gb|tb)$/i.exec(value.trim())
  if (!match) {
    return undefined
  }
  const unit = SIZE_UNITS[match[2].toLowerCase()]
  return unit !== undefined ? Number(match[1]) * unit : undefined
}

export function parseEta(value: string): number | undefined {
  const parts = value.split(':').map((part) => Number(part))
  if (parts.length === 0 || parts.some(Number.isNaN)) {
    return undefined
  }
  let seconds = 0
  for (const part of parts) {
    seconds = seconds * 60 + part
  }
  return seconds
}

export function parseProgressLine(line: string): DownloadProgress | undefined {
  const trimmed = line.trim()
  if (!/^\[download\]/.test(trimmed)) {
    return undefined
  }
  const percentMatch = /([\d.]+)%/.exec(trimmed)
  if (!percentMatch) {
    return undefined
  }
  const percent = Number(percentMatch[1])
  if (Number.isNaN(percent)) {
    return undefined
  }

  const progress: DownloadProgress = { percent }

  const totalMatch = /of\s+~?([\d.]+\s*(?:b|kib|mib|gib|tib|kb|mb|gb|tb))/i.exec(trimmed)
  if (totalMatch) {
    const totalBytes = parseSize(totalMatch[1])
    if (totalBytes !== undefined) {
      progress.totalBytes = totalBytes
      progress.downloadedBytes = Math.round((percent / 100) * totalBytes)
    }
  }

  const speedMatch = /at\s+([\d.]+\s*(?:b|kib|mib|gib|tib|kb|mb|gb|tb))\/s/i.exec(trimmed)
  if (speedMatch) {
    const speedBytes = parseSize(speedMatch[1])
    if (speedBytes !== undefined) {
      progress.speedBytesPerSecond = speedBytes
    }
  }

  const etaMatch = /ETA\s+(\d{1,3}(?::\d{2}){1,2})/.exec(trimmed)
  if (etaMatch) {
    const etaSeconds = parseEta(etaMatch[1])
    if (etaSeconds !== undefined) {
      progress.etaSeconds = etaSeconds
    }
  }

  return progress
}

export function isAbsolutePathLine(line: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(line) || /^[\\/]/.test(line)
}

function escapeTemplateLiteral(value: string): string {
  return value.replace(/%/g, '%%')
}

function isProcessingLine(line: string): boolean {
  return /^\[(merger|videoconvertor|extractaudio|embedthumbnail|fixup|metadata|sponsorblock)\]/i.test(
    line.trim()
  )
}

export function parseInspectionOutput(stdout: string): YtDlpMedia {
  const firstLine = stdout.split(/\r?\n/).find((line) => line.trim() !== '')
  if (!firstLine) {
    throw new AppError('ProcessError', 'yt-dlp returned no metadata.')
  }
  try {
    const parsed = JSON.parse(firstLine) as YtDlpMedia
    if (!parsed || typeof parsed.title !== 'string' || typeof parsed.id !== 'string') {
      throw new Error('missing required fields')
    }
    return parsed
  } catch {
    throw new AppError('ProcessError', 'yt-dlp returned malformed metadata.')
  }
}

export function parsePlaylistOutput(stdout: string): YtDlpMedia {
  const candidates: string[] = []
  const trimmed = stdout.trim()
  if (trimmed !== '') {
    candidates.push(trimmed)
  }
  const firstLine = stdout.split(/\r?\n/).find((line) => line.trim() !== '')
  if (firstLine) {
    candidates.push(firstLine)
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as YtDlpMedia
      if (parsed && typeof parsed.title === 'string' && typeof parsed.id === 'string') {
        return parsed
      }
    } catch {
      // Try the next candidate.
    }
  }
  throw new AppError('ProcessError', 'yt-dlp returned malformed playlist metadata.')
}

function extractErrorLine(stderr: string): string | undefined {
  const lines = stderr.split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (/^ERROR:/i.test(trimmed)) {
      return redactProxyCredentials(trimmed.replace(/^ERROR:\s*/i, ''))
    }
  }
  return undefined
}
