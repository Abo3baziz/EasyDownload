import type { InspectionResult, PlaylistInfo } from '../../../shared/types/media'
import type { ProxyConfig } from '../../../shared/utils/proxy'
import { isValidMediaUrl } from '../../../shared/utils/url'
import { AppError } from '../../utils/errors'
import type { DependencyManager } from '../dependencies/dependency-manager'
import type { YtDlpService } from '../ytdlp/ytdlp-service'
import type { YtDlpPlaylistEntry } from '../ytdlp/types'
import { normalizeMediaInfo } from './normalize'

export interface MediaService {
  inspectUrl(url: string): Promise<InspectionResult>
}

export interface MediaServiceOptions {
  dependencies: DependencyManager
  ytDlp: YtDlpService
  getProxy?: () => ProxyConfig | undefined | Promise<ProxyConfig | undefined>
}

export function createMediaService(options: MediaServiceOptions): MediaService {
  return {
    async inspectUrl(url: string): Promise<InspectionResult> {
      if (!isValidMediaUrl(url)) {
        throw new AppError('ValidationError', 'The provided URL is not a valid HTTP(S) URL.')
      }

      const ytDlp = await options.dependencies.checkYtDlp()
      if (!ytDlp.available) {
        throw new AppError('DependencyError', 'yt-dlp is not available.')
      }

      const proxy = options.getProxy ? await options.getProxy() : undefined
      const raw = proxy
        ? await options.ytDlp.inspectFlat(url, { proxy })
        : await options.ytDlp.inspectFlat(url)
      if (isPlaylist(raw)) {
        return { kind: 'playlist', playlist: normalizePlaylist(raw) }
      }
      return { kind: 'video', media: normalizeMediaInfo(raw) }
    }
  }
}

function isPlaylist(raw: unknown): boolean {
  if (typeof raw !== 'object' || raw === null) {
    return false
  }
  const candidate = raw as { _type?: unknown; entries?: unknown }
  return candidate._type === 'playlist' || Array.isArray(candidate.entries)
}

function normalizePlaylist(raw: {
  id?: string | null
  title?: string | null
  thumbnail?: string | null
  thumbnails?: Array<{ url?: string | null }> | null
  webpage_url_domain?: string | null
  webpage_url?: string | null
  extractor_key?: string | null
  extractor?: string | null
  entries?: Array<YtDlpPlaylistEntry | null>
}): PlaylistInfo {
  const entries: PlaylistInfo['entries'] = (raw.entries ?? []).flatMap((entry) => {
    if (!entry?.url) {
      return []
    }
    return [
      {
        id: entry.id ?? '',
        title: entry.title ?? entry.id ?? 'Untitled',
        url: entry.url,
        duration: entry.duration ?? undefined,
        thumbnail: entry.thumbnails?.find((t) => t.url)?.url ?? undefined
      }
    ]
  })

  return {
    id: raw.id ?? '',
    title: raw.title ?? 'Playlist',
    thumbnail: raw.thumbnail ?? raw.thumbnails?.find((t) => t.url)?.url ?? undefined,
    website: raw.webpage_url_domain ?? extractHostname(raw.webpage_url) ?? raw.extractor_key ?? raw.extractor ?? 'Unknown',
    entries
  }
}

function extractHostname(webpageUrl: string | null | undefined): string | undefined {
  if (!webpageUrl) {
    return undefined
  }
  try {
    return new URL(webpageUrl).hostname
  } catch {
    return undefined
  }
}
