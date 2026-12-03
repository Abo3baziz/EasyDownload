import { isRealCodec } from '../media/normalize'
import type { YtDlpFormat, YtDlpMedia } from '../ytdlp/types'

export interface MergeSource {
  audioFormatId?: string
  outputFormat: string
}

const WEBM_AUDIO_CODECS = /^(opus|vorbis)/i
const MP4_AUDIO_CODECS = /^(mp4a|aac|mp3|ac-3|ec-3|alac)/i
const WEBM_EXTENSIONS = new Set(['webm'])
const MP4_EXTENSIONS = new Set(['mp4', 'm4a', 'm4v', 'mov'])

/**
 * Chooses the audio stream and container for a video-only format. A WebM
 * video is paired with WebM/Opus audio when available; mixed streams fall
 * back to Matroska, which can hold every codec combination yt-dlp produces.
 */
export function selectMergeSource(
  media: YtDlpMedia,
  videoFormat: YtDlpFormat | undefined
): MergeSource {
  const videoExt = normalizeExtension(videoFormat?.ext)
  const candidates = (media.formats ?? []).filter(
    (format): format is YtDlpFormat =>
      format !== null &&
      !!format.url &&
      isRealCodec(format.acodec) &&
      !isRealCodec(format.vcodec)
  )
  const compatible = candidates.filter((format) =>
    isCompatibleAudio(format, videoExt)
  )
  const audio = highestBitrate(compatible) ?? highestBitrate(candidates)
  const audioFormatId = audio?.format_id?.trim() || undefined
  return {
    audioFormatId,
    outputFormat: resolveMergeContainer(videoFormat, audioFormatId ? audio : undefined)
  }
}

export function resolveMergeContainer(
  videoFormat: YtDlpFormat | undefined,
  audioFormat: YtDlpFormat | undefined
): string {
  const videoExt = normalizeExtension(videoFormat?.ext)
  const audioExt = normalizeExtension(audioFormat?.ext)
  if (!audioFormat) {
    if (WEBM_EXTENSIONS.has(videoExt)) {
      return 'webm'
    }
    if (MP4_EXTENSIONS.has(videoExt)) {
      return 'mp4'
    }
    return 'mkv'
  }
  if (
    WEBM_EXTENSIONS.has(videoExt) &&
    (WEBM_EXTENSIONS.has(audioExt) || WEBM_AUDIO_CODECS.test(audioFormat.acodec ?? ''))
  ) {
    return 'webm'
  }
  if (
    MP4_EXTENSIONS.has(videoExt) &&
    (MP4_EXTENSIONS.has(audioExt) || MP4_AUDIO_CODECS.test(audioFormat.acodec ?? ''))
  ) {
    return 'mp4'
  }
  return 'mkv'
}

function isCompatibleAudio(format: YtDlpFormat, videoExt: string): boolean {
  const audioExt = normalizeExtension(format.ext)
  if (videoExt === 'webm') {
    return WEBM_EXTENSIONS.has(audioExt) || WEBM_AUDIO_CODECS.test(format.acodec ?? '')
  }
  if (MP4_EXTENSIONS.has(videoExt)) {
    return MP4_EXTENSIONS.has(audioExt) || MP4_AUDIO_CODECS.test(format.acodec ?? '')
  }
  return false
}

function highestBitrate(formats: YtDlpFormat[]): YtDlpFormat | undefined {
  return [...formats].sort((a, b) => {
    const bitrateDifference = formatBitrate(b) - formatBitrate(a)
    if (bitrateDifference !== 0) {
      return bitrateDifference
    }
    const sizeDifference = formatSize(b) - formatSize(a)
    if (sizeDifference !== 0) {
      return sizeDifference
    }
    return (b.format_id ?? '').localeCompare(a.format_id ?? '', undefined, { numeric: true })
  })[0]
}

function formatBitrate(format: YtDlpFormat): number {
  return format.abr ?? format.tbr ?? -1
}

function formatSize(format: YtDlpFormat): number {
  return format.filesize ?? format.filesize_approx ?? -1
}

function normalizeExtension(ext: string | null | undefined): string {
  return (ext ?? '').toLowerCase()
}
