import { describe, expect, it, vi } from 'vitest'
import { AppError } from '../../utils/errors'
import type {
  ProcessManager,
  ProcessResult,
  StartStreamingOptions,
  StartedProcess
} from '../process/process-manager'
import {
  buildDownloadArgs,
  buildInspectArgs,
  buildPlaylistInspectArgs,
  createYtDlpService,
  isTransientDownloadFailure,
  parseEta,
  parseInspectionOutput,
  parsePlaylistOutput,
  parseProgressLine,
  parseSize,
  toDownloadError,
  toInspectionError
} from './ytdlp-service'

const SAMPLE_JSON = {
  id: 'abc123',
  title: 'Example Video',
  thumbnail: 'https://example.com/thumb.jpg',
  duration: 120,
  uploader: 'Example Channel',
  webpage_url_domain: 'www.youtube.com',
  formats: [
    {
      format_id: '137',
      ext: 'mp4',
      height: 1080,
      width: 1920,
      vcodec: 'avc1.640028',
      acodec: 'none',
      filesize_approx: 1048576,
      url: 'https://example.com/video.mp4'
    },
    {
      format_id: '18',
      ext: 'mp4',
      height: 360,
      vcodec: 'avc1.42001E',
      acodec: 'mp4a.40.2',
      url: 'https://example.com/small.mp4'
    }
  ]
}

function createMockProcesses(result?: ProcessResult, error?: Error): ProcessManager {
  const runToCompletion = vi.fn()
  if (error) {
    runToCompletion.mockRejectedValue(error)
  } else {
    runToCompletion.mockResolvedValue(result)
  }
  return { runToCompletion } as unknown as ProcessManager
}

function successResult(stdout: string): ProcessResult {
  return { stdout, stderr: '', exitCode: 0, timedOut: false }
}

describe('buildInspectArgs', () => {
  it('builds safe inspection arguments with the URL as a single argument', () => {
    const url = 'https://example.com/watch?v=123'
    expect(buildInspectArgs(url)).toEqual([
      '--dump-json',
      '--no-playlist',
      '--skip-download',
      '--no-warnings',
      '--encoding',
      'utf-8',
      url
    ])
  })

  it('passes the proxy as a single argument before the URL', () => {
    const url = 'https://example.com/watch?v=123'
    expect(buildInspectArgs(url, { url: 'http://127.0.0.1:8080' })).toEqual([
      '--dump-json',
      '--no-playlist',
      '--skip-download',
      '--no-warnings',
      '--encoding',
      'utf-8',
      '--proxy',
      'http://127.0.0.1:8080/',
      url
    ])
  })

  it('includes percent-encoded proxy authentication', () => {
    const args = buildInspectArgs('https://example.com/watch?v=123', {
      url: 'http://proxy.example.com:8080',
      username: 'user',
      password: 'p@ss word'
    })
    expect(args).toContain('http://user:p%40ss%20word@proxy.example.com:8080/')
  })

  it('omits the proxy argument for an invalid proxy URL', () => {
    const args = buildInspectArgs('https://example.com/watch?v=123', {
      url: 'file:///C:/proxy'
    })
    expect(args).not.toContain('--proxy')
  })
})

describe('buildPlaylistInspectArgs', () => {
  it('passes the proxy to flat playlist inspection', () => {
    const args = buildPlaylistInspectArgs('https://example.com/playlist?list=1', {
      url: 'socks5://proxy.example.com:1080'
    })
    expect(args).toEqual([
      '--dump-single-json',
      '--flat-playlist',
      '--skip-download',
      '--no-warnings',
      '--no-call-home',
      '--encoding',
      'utf-8',
      '--proxy',
      'socks5://proxy.example.com:1080',
      'https://example.com/playlist?list=1'
    ])
  })
})

describe('createYtDlpService.inspect', () => {
  it('parses the first JSON line of a successful inspection', async () => {
    const processes = createMockProcesses(successResult(JSON.stringify(SAMPLE_JSON)))
    const service = createYtDlpService({ processes })

    await expect(service.inspect('https://example.com/watch?v=abc123')).resolves.toEqual(SAMPLE_JSON)
    expect(processes.runToCompletion).toHaveBeenCalledWith('yt-dlp', {
      args: buildInspectArgs('https://example.com/watch?v=abc123'),
      timeoutMs: 60_000
    })
  })

  it('passes the configured proxy to inspection', async () => {
    const processes = createMockProcesses(successResult(JSON.stringify(SAMPLE_JSON)))
    const service = createYtDlpService({ processes })

    await service.inspect('https://example.com/watch?v=abc123', {
      proxy: { url: 'http://127.0.0.1:8080' }
    })

    expect(processes.runToCompletion).toHaveBeenCalledWith('yt-dlp', {
      args: buildInspectArgs('https://example.com/watch?v=abc123', {
        url: 'http://127.0.0.1:8080'
      }),
      timeoutMs: 60_000
    })
  })

  it('maps an unsupported URL message to UnsupportedMediaError', async () => {
    const processes = createMockProcesses({
      stdout: '',
      stderr: 'ERROR: Unsupported URL: https://example.com/bad',
      exitCode: 1,
      timedOut: false
    })
    const service = createYtDlpService({ processes })

    await expect(service.inspect('https://example.com/bad')).rejects.toMatchObject({
      code: 'UnsupportedMediaError'
    })
  })

  it('maps network failure output to NetworkError', async () => {
    const processes = createMockProcesses({
      stdout: '',
      stderr: 'ERROR: Unable to download webpage: HTTP Error 403: Forbidden',
      exitCode: 1,
      timedOut: false
    })
    const service = createYtDlpService({ processes })

    await expect(service.inspect('https://example.com/private')).rejects.toMatchObject({
      code: 'NetworkError'
    })
  })

  it('maps a timed-out process to a retryable NetworkError', async () => {
    const processes = createMockProcesses({
      stdout: '',
      stderr: '',
      exitCode: null,
      timedOut: true
    })
    const service = createYtDlpService({ processes })

    await expect(service.inspect('https://example.com/slow')).rejects.toMatchObject({
      code: 'NetworkError'
    })
  })

  it('maps a generic failure to ProcessError with the yt-dlp error line', async () => {
    const processes = createMockProcesses({
      stdout: '',
      stderr: 'ERROR: [foo] 123: Something went wrong',
      exitCode: 1,
      timedOut: false
    })
    const service = createYtDlpService({ processes })

    await expect(service.inspect('https://example.com/fail')).rejects.toMatchObject({
      code: 'ProcessError',
      message: '[foo] 123: Something went wrong'
    })
  })

  it('maps a missing executable to DependencyError', async () => {
    const processes = createMockProcesses(undefined, Object.assign(new Error('spawn yt-dlp ENOENT'), { code: 'ENOENT' }))
    const service = createYtDlpService({ processes })

    await expect(service.inspect('https://example.com/v')).rejects.toMatchObject({
      code: 'DependencyError'
    })
  })

  it('respects a custom command and timeout', async () => {
    const processes = createMockProcesses(successResult(JSON.stringify(SAMPLE_JSON)))
    const service = createYtDlpService({ processes, ytDlpCommand: '/opt/bin/yt-dlp', timeoutMs: 10_000 })

    await service.inspect('https://example.com/watch?v=abc123')
    expect(processes.runToCompletion).toHaveBeenCalledWith('/opt/bin/yt-dlp', {
      args: expect.any(Array),
      timeoutMs: 10_000
    })
  })
})

describe('parseInspectionOutput', () => {
  it('parses a single JSON object from stdout', () => {
    expect(parseInspectionOutput(JSON.stringify(SAMPLE_JSON))).toEqual(SAMPLE_JSON)
  })

  it('throws a ProcessError for empty stdout', () => {
    expect(() => parseInspectionOutput('')).toThrow(AppError)
  })

  it('throws a ProcessError for malformed JSON', () => {
    expect(() => parseInspectionOutput('{invalid')).toThrow(AppError)
  })
})

describe('buildPlaylistInspectArgs', () => {
  it('builds flat-playlist inspection arguments with the URL as a single argument', () => {
    const url = 'https://www.youtube.com/playlist?list=PL123'
    expect(buildPlaylistInspectArgs(url)).toEqual([
      '--dump-single-json',
      '--flat-playlist',
      '--skip-download',
      '--no-warnings',
      '--no-call-home',
      '--encoding',
      'utf-8',
      url
    ])
  })
})

describe('parsePlaylistOutput', () => {
  it('parses a single-line playlist JSON object', () => {
    const playlist = {
      id: 'PL123',
      title: 'Example Playlist',
      _type: 'playlist',
      entries: [{ id: 'v1', title: 'Video One', url: 'https://example.com/v1' }]
    }
    expect(parsePlaylistOutput(JSON.stringify(playlist))).toEqual(playlist)
  })

  it('parses a pretty-printed playlist JSON object spanning multiple lines', () => {
    const playlist = {
      id: 'PL123',
      title: 'Example Playlist',
      _type: 'playlist',
      entries: [{ id: 'v1', title: 'Video One', url: 'https://example.com/v1' }]
    }
    expect(parsePlaylistOutput(JSON.stringify(playlist, null, 2))).toEqual(playlist)
  })

  it('throws a ProcessError for malformed playlist JSON', () => {
    expect(() => parsePlaylistOutput('{invalid')).toThrow(AppError)
  })
})

describe('createYtDlpService.inspectFlat', () => {
  it('parses a successful flat-playlist inspection', async () => {
    const playlist = {
      id: 'PL123',
      title: 'Example Playlist',
      _type: 'playlist',
      entries: [{ id: 'v1', title: 'Video One', url: 'https://example.com/v1' }]
    }
    const processes = createMockProcesses(successResult(JSON.stringify(playlist)))
    const service = createYtDlpService({ processes })

    await expect(service.inspectFlat('https://www.youtube.com/playlist?list=PL123')).resolves.toEqual(
      playlist
    )
    expect(processes.runToCompletion).toHaveBeenCalledWith('yt-dlp', {
      args: buildPlaylistInspectArgs('https://www.youtube.com/playlist?list=PL123'),
      timeoutMs: 60_000
    })
  })

  it('maps a non-zero exit to an inspection error', async () => {
    const processes = createMockProcesses({
      stdout: '',
      stderr: 'ERROR: Unsupported URL: https://example.com/bad',
      exitCode: 1,
      timedOut: false
    })
    const service = createYtDlpService({ processes })

    await expect(service.inspectFlat('https://example.com/bad')).rejects.toMatchObject({
      code: 'UnsupportedMediaError'
    })
  })
})

describe('buildDownloadArgs', () => {
  it('forces progress output because --print implies quiet mode', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads')
    expect(args).toContain('--progress')
    expect(args).toContain('--print')
  })

  it('builds download arguments with the format id, output template, and URL', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads')
    expect(args).toEqual([
      '--newline',
      '--no-playlist',
      '--progress',
      '--encoding',
      'utf-8',
      '-f',
      '137',
      '-o',
      '%(title)s [%(id)s] [137].%(ext)s',
      '--paths',
      'home:D:\\Downloads',
      '--print',
      'after_move:filepath',
      'https://example.com/watch?v=1'
    ])
  })

  it('requests best audio and a merge container when merging is enabled', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads', {
      merge: { outputFormat: 'mp4' }
    })
    expect(args).toEqual([
      '--newline',
      '--no-playlist',
      '--progress',
      '--encoding',
      'utf-8',
      '-f',
      '137+bestaudio',
      '-o',
      '%(title)s [%(id)s] [137].%(ext)s',
      '--paths',
      'home:D:\\Downloads',
      '--print',
      'after_move:filepath',
      '--merge-output-format',
      'mp4',
      'https://example.com/watch?v=1'
    ])
  })

  it('uses an explicit audio format id when selecting a merge source', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '248', 'D:\\Downloads', {
      merge: { outputFormat: 'webm', audioFormatId: '251' }
    })
    expect(args).toEqual([
      '--newline',
      '--no-playlist',
      '--progress',
      '--encoding',
      'utf-8',
      '-f',
      '248+251',
      '-o',
      '%(title)s [%(id)s] [248].%(ext)s',
      '--paths',
      'home:D:\\Downloads',
      '--print',
      'after_move:filepath',
      '--merge-output-format',
      'webm',
      'https://example.com/watch?v=1'
    ])
  })

  it('routes temporary files to a per-download directory', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads', {
      tempDirectory: 'C:\\Temp\\job-1'
    })
    expect(args).toContain('--paths')
    expect(args).toContain('temp:C:\\Temp\\job-1')
  })

  it('passes the proxy to downloads', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads', {
      proxy: {
        url: 'http://proxy.example.com:8080',
        username: 'user',
        password: 'secret'
      }
    })
    expect(args).toEqual([
      '--newline',
      '--no-playlist',
      '--progress',
      '--encoding',
      'utf-8',
      '--proxy',
      'http://user:secret@proxy.example.com:8080/',
      '-f',
      '137',
      '-o',
      '%(title)s [%(id)s] [137].%(ext)s',
      '--paths',
      'home:D:\\Downloads',
      '--print',
      'after_move:filepath',
      'https://example.com/watch?v=1'
    ])
  })

  it('selects best audio without forcing a container when merging has no output format', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '248', 'D:\\Downloads', {
      merge: {}
    })
    expect(args).toEqual([
      '--newline',
      '--no-playlist',
      '--progress',
      '--encoding',
      'utf-8',
      '-f',
      '248+bestaudio',
      '-o',
      '%(title)s [%(id)s] [248].%(ext)s',
      '--paths',
      'home:D:\\Downloads',
      '--print',
      'after_move:filepath',
      'https://example.com/watch?v=1'
    ])
  })

  it('points yt-dlp at the bundled ffmpeg location when provided', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads', {
      merge: { outputFormat: 'mp4' },
      ffmpegLocation: 'D:\\app\\resources\\bin'
    })
    expect(args).toEqual([
      '--newline',
      '--no-playlist',
      '--progress',
      '--encoding',
      'utf-8',
      '-f',
      '137+bestaudio',
      '-o',
      '%(title)s [%(id)s] [137].%(ext)s',
      '--paths',
      'home:D:\\Downloads',
      '--print',
      'after_move:filepath',
      '--merge-output-format',
      'mp4',
      '--ffmpeg-location',
      'D:\\app\\resources\\bin',
      'https://example.com/watch?v=1'
    ])
  })

  it('omits the ffmpeg location when none is provided', () => {
    const args = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads')
    expect(args).not.toContain('--ffmpeg-location')
  })

  it('produces distinct output templates for different formats of the same video', () => {
    const outputOf = (args: readonly string[]): string => {
      const index = args.indexOf('-o')
      return args[index + 1]!
    }
    const args1080 = buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads')
    const args720 = buildDownloadArgs('https://example.com/watch?v=1', '18', 'D:\\Downloads')

    expect(outputOf(args1080)).not.toBe(outputOf(args720))
    expect(outputOf(args1080)).toContain('[137]')
    expect(outputOf(args720)).toContain('[18]')
  })
})

describe('parseSize', () => {
  it('parses binary units', () => {
    expect(parseSize('1.17GiB')).toBe(1.17 * 1024 ** 3)
    expect(parseSize('288.32MiB')).toBe(288.32 * 1024 ** 2)
    expect(parseSize('512KiB')).toBe(512 * 1024)
  })

  it('parses decimal units', () => {
    expect(parseSize('1.5MB')).toBe(1_500_000)
  })

  it('returns undefined for unknown units', () => {
    expect(parseSize('1.5XB')).toBeUndefined()
  })
})

describe('parseEta', () => {
  it('parses MM:SS and HH:MM:SS', () => {
    expect(parseEta('01:32')).toBe(92)
    expect(parseEta('01:01:32')).toBe(3692)
  })

  it('returns undefined for invalid values', () => {
    expect(parseEta('abc')).toBeUndefined()
  })
})

describe('parseProgressLine', () => {
  it('parses percent, size, speed, and ETA from a yt-dlp progress line', () => {
    expect(parseProgressLine('[download]  72.1% of 1.17GiB at 4.8MiB/s ETA 01:32')).toEqual({
      percent: 72.1,
      downloadedBytes: Math.round(0.721 * 1.17 * 1024 ** 3),
      totalBytes: 1.17 * 1024 ** 3,
      speedBytesPerSecond: 4.8 * 1024 ** 2,
      etaSeconds: 92
    })
  })

  it('parses a completion line without speed or ETA', () => {
    expect(parseProgressLine('[download] 100% of 1.17GiB')).toEqual({
      percent: 100,
      downloadedBytes: Math.round(1.17 * 1024 ** 3),
      totalBytes: 1.17 * 1024 ** 3
    })
  })

  it('returns undefined for non-progress lines', () => {
    expect(parseProgressLine('[download] Destination: /tmp/video.mp4')).toBeUndefined()
    expect(parseProgressLine('[Merger] Merging formats into "video.mp4"')).toBeUndefined()
  })
})

describe('toDownloadError', () => {
  function result(stderr: string): ProcessResult {
    return { stdout: '', stderr, exitCode: 1, timedOut: false }
  }

  it('maps a 404 to a non-retryable DownloadError', () => {
    expect(toDownloadError(result('ERROR: Unable to download webpage: HTTP Error 404')).code).toBe(
      'DownloadError'
    )
  })

  it('does not let a title in the Destination line override the real error', () => {
    expect(
      toDownloadError({
        stdout: '[download] Destination: D:\\Downloads\\Permission to Dance [abc] [137].mp4',
        stderr: 'ERROR: unable to download video data: HTTP Error 503: Service Unavailable',
        exitCode: 1
      })
    ).toMatchObject({ code: 'NetworkError' })
  })

  it('attaches the yt-dlp error line as details for network failures', () => {
    expect(
      toDownloadError(result('ERROR: unable to download video data: HTTP Error 403: Forbidden'))
    ).toMatchObject({
      code: 'NetworkError',
      details: 'unable to download video data: HTTP Error 403: Forbidden'
    })
  })

  it('maps a missing format to DownloadError with recovery guidance', () => {
    expect(
      toDownloadError(result('ERROR: [youtube] abc: Requested format is not available'))
    ).toMatchObject({
      code: 'DownloadError',
      message: expect.stringContaining('no longer available')
    })
  })

  it('maps filesystem failures to FilesystemError', () => {
    expect(toDownloadError(result('ERROR: unable to write to file: No space left on device')).code).toBe(
      'FilesystemError'
    )
  })

  it('prioritizes filesystem failures over the generic download wording', () => {
    expect(
      toDownloadError(result('ERROR: unable to download video data: [Errno 28] No space left on device'))
        .code
    ).toBe('FilesystemError')
    expect(
      toDownloadError(result('ERROR: unable to download video data: [Errno 13] Permission denied')).code
    ).toBe('FilesystemError')
    expect(
      toDownloadError(result('ERROR: unable to download video data: [Errno 2] No such file or directory'))
        .code
    ).toBe('FilesystemError')
    expect(
      toDownloadError(result('ERROR: unable to write file: [WinError 206] The filename or extension is too long'))
        .code
    ).toBe('FilesystemError')
  })

  it('maps processing failures to ProcessingError', () => {
    expect(
      toDownloadError(result('ERROR: [Merger] ffmpeg exited with code 1')).code
    ).toBe('ProcessingError')
  })

  it('falls back to ProcessError with the yt-dlp error line', () => {
    expect(toDownloadError(result('ERROR: [foo] 123: Unexpected failure'))).toMatchObject({
      code: 'ProcessError',
      message: '[foo] 123: Unexpected failure'
    })
  })

  it('reports proxy connection failures without retrying', () => {
    expect(toDownloadError(result('ERROR: Unable to connect to proxy')).code).toBe('NetworkError')
    expect(
      toDownloadError(result('ERROR: proxy authentication required')).code
    ).toBe('NetworkError')
    expect(isTransientDownloadFailure(result('ERROR: Unable to connect to proxy'))).toBe(false)
  })

  it('does not treat a proxy connection failure with connection wording as transient', () => {
    const failure = result('ERROR: Unable to connect to proxy: Connection refused')

    expect(toDownloadError(failure).code).toBe('NetworkError')
    expect(isTransientDownloadFailure(failure)).toBe(false)
  })

  it('removes proxy credentials from error details', () => {
    const error = toDownloadError(
      result('ERROR: Unable to connect to proxy http://user:secret@proxy.example.com:8080')
    )
    expect(error.details).toBe(
      'Unable to connect to proxy http://[redacted]@proxy.example.com:8080'
    )
    expect(String(error.details)).not.toContain('secret')
  })
})

describe('isTransientDownloadFailure', () => {
  function result(stderr: string): ProcessResult {
    return { stdout: '', stderr, exitCode: 1, timedOut: false }
  }

  it('classifies a 403 on video data as transient', () => {
    expect(
      isTransientDownloadFailure(result('ERROR: unable to download video data: HTTP Error 403: Forbidden'))
    ).toBe(true)
  })

  it('classifies a 429 rate limit as transient', () => {
    expect(
      isTransientDownloadFailure(result('ERROR: unable to download webpage: HTTP Error 429: Too Many Requests'))
    ).toBe(true)
  })

  it('classifies a connection timeout as transient', () => {
    expect(isTransientDownloadFailure(result('ERROR: unable to download video data: Read timed out'))).toBe(true)
  })

  it('does not classify a permanently unavailable video as transient', () => {
    expect(
      isTransientDownloadFailure(result('ERROR: [youtube] abc: Video unavailable'))
    ).toBe(false)
  })

  it('does not classify a geo-restricted video as transient', () => {
    expect(
      isTransientDownloadFailure(result('ERROR: [youtube] abc: The video is not available in this country'))
    ).toBe(false)
  })

  it('does not classify a bot-check as transient', () => {
    expect(
      isTransientDownloadFailure(result('ERROR: Sign in to confirm you are not a bot'))
    ).toBe(false)
  })

  it('does not classify an unrelated failure as transient', () => {
    expect(isTransientDownloadFailure(result('ERROR: [foo] 123: Unexpected failure'))).toBe(false)
  })

  it('does not treat a progress Destination line as a filesystem failure', () => {
    expect(
      isTransientDownloadFailure({
        stdout: '[download] Destination: D:\\Downloads\\Permission to Dance [id] [18].mp4',
        stderr: 'ERROR: unable to download video data: HTTP Error 503'
      })
    ).toBe(true)
  })

  it('classifies DNS and unreachable-network failures as transient', () => {
    expect(
      isTransientDownloadFailure(
        result('ERROR: unable to download webpage: <urlopen error [Errno 11001] getaddrinfo failed>')
      )
    ).toBe(true)
    expect(
      isTransientDownloadFailure(result('ERROR: unable to download webpage: Network is unreachable'))
    ).toBe(true)
  })

  it('does not classify disk or permission failures as transient', () => {
    expect(
      isTransientDownloadFailure(
        result('ERROR: unable to download video data: [Errno 28] No space left on device')
      )
    ).toBe(false)
    expect(
      isTransientDownloadFailure(
        result('ERROR: unable to download video data: [Errno 13] Permission denied')
      )
    ).toBe(false)
  })
})

describe('toInspectionError', () => {
  function result(stderr: string): ProcessResult {
    return { stdout: '', stderr, exitCode: 1, timedOut: false }
  }

  it('does not classify a permanently unavailable video as a transient network error', () => {
    expect(toInspectionError(result('ERROR: [youtube] abc: Video unavailable')).code).toBe(
      'DownloadError'
    )
    expect(
      toInspectionError(result('ERROR: [youtube] abc: The video is not available in this country'))
        .code
    ).toBe('DownloadError')
    expect(
      toInspectionError(result('ERROR: Sign in to confirm you are not a bot')).code
    ).toBe('DownloadError')
  })

  it('keeps transient network failures as NetworkError', () => {
    expect(
      toInspectionError(result('ERROR: unable to download webpage: HTTP Error 503')).code
    ).toBe('NetworkError')
    expect(
      toInspectionError(result('ERROR: unable to download webpage: Read timed out')).code
    ).toBe('NetworkError')
    expect(
      toInspectionError(
        result('ERROR: unable to download webpage: <urlopen error [Errno 11001] getaddrinfo failed>')
      ).code
    ).toBe('NetworkError')
    expect(
      toInspectionError(result('ERROR: unable to download webpage: Network is unreachable')).code
    ).toBe('NetworkError')
  })

  it('keeps non-transient HTTP failures from being retried', () => {
    expect(
      toInspectionError(result('ERROR: Unable to download webpage: HTTP Error 404')).code
    ).toBe('DownloadError')
  })

  it('reports proxy connection failures with clear guidance', () => {
    expect(toInspectionError(result('ERROR: Unable to connect to proxy')).message).toMatch(
      /configured proxy/i
    )
  })

  it('removes proxy credentials from inspection error details', () => {
    const error = toInspectionError(
      result('ERROR: Unable to connect to proxy http://user:secret@proxy.example.com:8080')
    )
    expect(error.details).toBe(
      'Unable to connect to proxy http://[redacted]@proxy.example.com:8080'
    )
  })
})

describe('createYtDlpService.startDownload', () => {
  function createStreamingProcesses(overrides: {
    exitCode?: number | null
    stdout?: string
    stderr?: string
    rejectWith?: Error
  } = {}) {
    const kill = vi.fn()
    const result = overrides.rejectWith
      ? Promise.reject(overrides.rejectWith)
      : Promise.resolve({
          stdout: overrides.stdout ?? '',
          stderr: overrides.stderr ?? '',
          exitCode: overrides.exitCode ?? 0,
          timedOut: false
        } satisfies ProcessResult)
    const startStreaming = vi.fn().mockImplementation(
      (_command: string, options?: StartStreamingOptions): StartedProcess => {
        for (const line of (overrides.stdout ?? '').split(/\r?\n/)) {
          if (line !== '') options?.onStdout?.(line)
        }
        for (const line of (overrides.stderr ?? '').split(/\r?\n/)) {
          if (line !== '') options?.onStderr?.(line)
        }
        return { result, kill }
      }
    )
    return {
      processes: { startStreaming } as unknown as ProcessManager,
      startStreaming,
      kill
    }
  }

  it('runs yt-dlp with the download arguments and resolves the process result', async () => {
    const { processes, startStreaming } = createStreamingProcesses({
      exitCode: 0,
      stderr: '[download] 100% of 10.00MiB\n'
    })
    const service = createYtDlpService({ processes })

    const handle = service.startDownload({
      url: 'https://example.com/watch?v=1',
      formatId: '137',
      directory: 'D:\\Downloads'
    })

    expect(startStreaming).toHaveBeenCalledWith('yt-dlp', {
      args: buildDownloadArgs('https://example.com/watch?v=1', '137', 'D:\\Downloads'),
      onStdout: expect.any(Function),
      onStderr: expect.any(Function)
    })

    const result = await handle.result
    expect(result.exitCode).toBe(0)
    expect(result.cancelled).toBe(false)
  })

  it('merges best audio into a video-only format when requested', async () => {
    const { processes, startStreaming } = createStreamingProcesses({ exitCode: 0 })
    const service = createYtDlpService({ processes })

    service.startDownload({
      url: 'https://example.com/watch?v=1',
      formatId: '137',
      directory: 'D:\\Downloads',
      mergeAudio: true,
      mergeOutputFormat: 'mp4'
    })

    expect(startStreaming).toHaveBeenCalledWith(
      'yt-dlp',
      expect.objectContaining({
        args: expect.arrayContaining(['-f', '137+bestaudio', '--merge-output-format', 'mp4'])
      })
    )
  })

  it('passes an explicit audio format and temp directory to yt-dlp', () => {
    const { processes, startStreaming } = createStreamingProcesses({ exitCode: 0 })
    const service = createYtDlpService({ processes })

    service.startDownload({
      url: 'https://example.com/watch?v=1',
      formatId: '248',
      directory: 'D:\\Downloads',
      mergeAudio: true,
      audioFormatId: '251',
      mergeOutputFormat: 'webm',
      tempDirectory: 'C:\\Temp\\job-1'
    })

    expect(startStreaming).toHaveBeenCalledWith(
      'yt-dlp',
      expect.objectContaining({
        args: expect.arrayContaining([
          '-f',
          '248+251',
          '--merge-output-format',
          'webm',
          '--paths',
          'temp:C:\\Temp\\job-1'
        ])
      })
    )
  })

  it('passes the bundled ffmpeg location to yt-dlp', async () => {
    const { processes, startStreaming } = createStreamingProcesses({ exitCode: 0 })
    const service = createYtDlpService({ processes, ffmpegLocation: 'D:\\app\\resources\\bin' })

    service.startDownload({
      url: 'https://example.com/watch?v=1',
      formatId: '137',
      directory: 'D:\\Downloads',
      mergeAudio: true
    })

    expect(startStreaming).toHaveBeenCalledWith(
      'yt-dlp',
      expect.objectContaining({
        args: expect.arrayContaining(['--ffmpeg-location', 'D:\\app\\resources\\bin'])
      })
    )
  })

  it('reports progress and the destination via callbacks', async () => {
    const { processes } = createStreamingProcesses({
      exitCode: 0,
      stderr: '[download] Destination: D:\\Downloads\\Example.mp4\n[download]  50% of 10.00MiB\n'
    })
    const service = createYtDlpService({ processes })
    const onProgress = vi.fn()
    const onPhase = vi.fn()

    const handle = service.startDownload(
      { url: 'https://example.com/watch?v=1', formatId: '18', directory: 'D:\\Downloads' },
      { onProgress, onPhase }
    )

    const result = await handle.result
    expect(result.destination).toBe('D:\\Downloads\\Example.mp4')
    expect(onProgress).toHaveBeenCalledWith({
      percent: 50,
      downloadedBytes: Math.round(0.5 * 10 * 1024 ** 2),
      totalBytes: 10 * 1024 ** 2
    })
    expect(onPhase).toHaveBeenCalledWith('downloading')
  })

  it('spreads merged video and audio progress across the whole download', async () => {
    const { processes } = createStreamingProcesses({
      stderr:
        '[download] Destination: D:\\Downloads\\Example.f137.mp4\n' +
        '[download]  50% of 10.00MiB\n' +
        '[download] 100% of 10.00MiB\n' +
        '[download] Destination: D:\\Downloads\\Example.f251.webm\n' +
        '[download]   8% of 2.00MiB\n' +
        '[download] 100% of 2.00MiB\n'
    })
    const onProgress = vi.fn()
    const service = createYtDlpService({ processes })

    await service
      .startDownload(
        {
          url: 'https://example.com/watch?v=1',
          formatId: '137',
          directory: 'D:\\Downloads',
          mergeAudio: true
        },
        { onProgress }
      )
      .result

    expect(onProgress.mock.calls.map(([progress]) => progress.percent)).toEqual([25, 50, 54, 100])
  })

  it('starts at zero when the first stream is complete before progress begins', async () => {
    const { processes } = createStreamingProcesses({
      stderr:
        '[download] 100% of 10.00MiB\n' +
        '[download]   8% of 2.00MiB\n' +
        '[download]  40% of 2.00MiB\n' +
        '[download] 100% of 2.00MiB\n'
    })
    const onProgress = vi.fn()
    const service = createYtDlpService({ processes })

    await service
      .startDownload(
        {
          url: 'https://example.com/watch?v=1',
          formatId: '137',
          directory: 'D:\\Downloads',
          mergeAudio: true
        },
        { onProgress }
      )
      .result

    expect(onProgress.mock.calls.map(([progress]) => progress.percent)).toEqual([0, 8, 40, 100])
  })

  it('keeps the full range for the remaining stream when its destination is reported', async () => {
    const { processes } = createStreamingProcesses({
      stderr:
        '[download] Destination: D:\\Downloads\\Example.f137.mp4\n' +
        '[download] 100% of 10.00MiB\n' +
        '[download] Destination: D:\\Downloads\\Example.f251.webm\n' +
        '[download]  25% of 2.00MiB\n'
    })
    const onProgress = vi.fn()
    const service = createYtDlpService({ processes })

    await service
      .startDownload(
        {
          url: 'https://example.com/watch?v=1',
          formatId: '137',
          directory: 'D:\\Downloads',
          mergeAudio: true
        },
        { onProgress }
      )
      .result

    expect(onProgress.mock.calls.map(([progress]) => progress.percent)).toEqual([0, 25])
  })

  it('advances when a remaining stream resumes near completion without a destination', async () => {
    const { processes } = createStreamingProcesses({
      stderr: '[download] 100% of 10.00MiB\n[download]  96% of 2.00MiB\n'
    })
    const onProgress = vi.fn()
    const service = createYtDlpService({ processes })

    await service
      .startDownload(
        {
          url: 'https://example.com/watch?v=1',
          formatId: '137',
          directory: 'D:\\Downloads',
          mergeAudio: true
        },
        { onProgress }
      )
      .result

    expect(onProgress.mock.calls.map(([progress]) => progress.percent)).toEqual([0, 96])
  })

  it('reports the final merged file as the destination for merged downloads', async () => {
    const { processes } = createStreamingProcesses({
      exitCode: 0,
      stderr:
        '[download] Destination: D:\\Downloads\\Example.f137.mp4\n' +
        '[download] Destination: D:\\Downloads\\Example.f251.webm\n' +
        '[Merger] Merging formats into "D:\\Downloads\\Example.mp4"\n'
    })
    const service = createYtDlpService({ processes })

    const result = await service
      .startDownload({
        url: 'https://example.com/watch?v=1',
        formatId: '137',
        directory: 'D:\\Downloads',
        mergeAudio: true
      })
      .result

    expect(result.destination).toBe('D:\\Downloads\\Example.mp4')
  })

  it('reports the processing phase when post-processing lines appear', async () => {
    const { processes } = createStreamingProcesses({
      exitCode: 0,
      stderr: '[Merger] Merging formats into "video.mp4"\n'
    })
    const service = createYtDlpService({ processes })
    const onPhase = vi.fn()

    await service
      .startDownload(
        { url: 'https://example.com/watch?v=1', formatId: '137', directory: 'D:\\Downloads' },
        { onPhase }
      )
      .result

    expect(onPhase).toHaveBeenCalledWith('processing')
  })

  it('captures the final path printed on stdout and prefers it over parsed lines', async () => {
    const kill = vi.fn()
    const startStreaming = vi.fn().mockImplementation(
      (_command: string, options?: StartStreamingOptions): StartedProcess => {
        for (const line of ['[download] Destination: D:\\Downloads\\Stale.mp4']) {
          options?.onStderr?.(line)
        }
        for (const line of [
          'D:\\Downloads\\Example.f137.mp4',
          'D:\\Downloads\\Example.f251.webm',
          'D:\\Downloads\\Example.mp4'
        ]) {
          options?.onStdout?.(line)
        }
        return {
          result: Promise.resolve({
            stdout: '',
            stderr: '',
            exitCode: 0,
            timedOut: false
          } satisfies ProcessResult),
          kill
        }
      }
    )
    const processes = { startStreaming } as unknown as ProcessManager
    const service = createYtDlpService({ processes })

    const result = await service
      .startDownload({
        url: 'https://example.com/watch?v=1',
        formatId: '137',
        directory: 'D:\\Downloads',
        mergeAudio: true
      })
      .result

    expect(result.destination).toBe('D:\\Downloads\\Example.mp4')
  })

  it('ignores path-like lines on stderr', async () => {
    const { processes } = createStreamingProcesses({
      exitCode: 0,
      stderr: 'D:\\Downloads\\Example.mp4\n'
    })
    const service = createYtDlpService({ processes })

    const result = await service
      .startDownload({
        url: 'https://example.com/watch?v=1',
        formatId: '18',
        directory: 'D:\\Downloads'
      })
      .result

    expect(result.destination).toBeUndefined()
  })

  it('keeps the parsed destination when the print line never appears', async () => {
    const { processes } = createStreamingProcesses({
      exitCode: 0,
      stderr: '[download] Destination: D:\\Downloads\\Example.mp4\n'
    })
    const service = createYtDlpService({ processes })

    const result = await service
      .startDownload({
        url: 'https://example.com/watch?v=1',
        formatId: '18',
        directory: 'D:\\Downloads'
      })
      .result

    expect(result.destination).toBe('D:\\Downloads\\Example.mp4')
  })

  it('kills the process and reports cancellation when cancel is called', async () => {
    const { processes, kill } = createStreamingProcesses({
      exitCode: null,
      stderr: '[download]  10% of 10.00MiB\n'
    })
    const service = createYtDlpService({ processes })

    const handle = service.startDownload({
      url: 'https://example.com/watch?v=1',
      formatId: '18',
      directory: 'D:\\Downloads'
    })

    handle.cancel()

    const result = await handle.result
    expect(kill).toHaveBeenCalled()
    expect(result.cancelled).toBe(true)
  })

  it('kills the process and reports pause without cancellation', async () => {
    const { processes, kill } = createStreamingProcesses({ exitCode: null })
    const service = createYtDlpService({ processes })
    const handle = service.startDownload({
      url: 'https://example.com/watch?v=1',
      formatId: '18',
      directory: 'D:\\Downloads'
    })

    handle.pause?.()

    const result = await handle.result
    expect(kill).toHaveBeenCalled()
    expect(result.paused).toBe(true)
    expect(result.cancelled).toBe(false)
  })

  it('maps a missing executable to DependencyError', async () => {
    const { processes } = createStreamingProcesses({
      rejectWith: Object.assign(new Error('spawn yt-dlp ENOENT'), { code: 'ENOENT' })
    })
    const service = createYtDlpService({ processes })

    const handle = service.startDownload({
      url: 'https://example.com/watch?v=1',
      formatId: '18',
      directory: 'D:\\Downloads'
    })

    await expect(handle.result).rejects.toMatchObject({ code: 'DependencyError' })
  })
})
