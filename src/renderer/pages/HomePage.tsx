import { useState } from 'react'
import type { AppError } from '../../shared/types/errors'
import type { PlaylistFormat } from '../../shared/types/download'
import type { Download } from '../../shared/types/download'
import type { InspectionResult, MediaFormat, MediaInfo, PlaylistInfo } from '../../shared/types/media'
import { formatBytes, formatDuration } from '../../shared/utils/format'
import { ErrorAlert } from '../components/ErrorAlert'
import { MediaThumbnail } from '../components/MediaThumbnail'
import { ProgressBar } from '../components/ProgressBar'
import { useDownloadsData } from '../state/downloadState'
import { useMediaDownloader } from '../hooks/useMediaDownloader'
import { useHomeState } from '../state/homeState'

export function HomePage({ onNavigateDownloads }: { onNavigateDownloads?: () => void }) {
  const api = useMediaDownloader()
  const { downloads } = useDownloadsData()
  const {
    url,
    setUrl,
    clearUrl,
    getInspection,
    setInspection,
    isDownloading,
    markDownloading,
    unmarkDownloading,
    isPlaylistActive,
    markPlaylistDownloading,
    unmarkPlaylistDownloading
  } = useHomeState()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const inspection = url.trim() === '' ? null : (getInspection(url) ?? null)

  async function handleInspect() {
    const targetUrl = url
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await api.inspectUrl(targetUrl)
      if (result.ok) {
        setInspection(targetUrl, result.data)
      } else {
        setError(result.error)
      }
    } catch (err) {
      setError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err)
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleDownload(format: MediaFormat) {
    if (!inspection || inspection.kind !== 'video') {
      return
    }
    if (!markDownloading(url, format.id)) {
      return
    }
    setError(null)
    setNotice(null)
    try {
      const settings = await api.getSettings()
      if (!settings.ok) {
        unmarkDownloading(url, format.id)
        setError(settings.error)
        return
      }
      const result = await api.startDownload({
        url,
        formatId: format.id,
        directory: settings.data.downloadDirectory
      })
      if (result.ok) {
        setNotice('Download started. Track its progress on the Downloads page.')
      } else {
        unmarkDownloading(url, format.id)
        setError(result.error)
      }
    } catch (err) {
      unmarkDownloading(url, format.id)
      setError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err)
      })
    }
  }

  async function handleDownloadPlaylist(playlist: PlaylistInfo, preset: PlaylistFormat) {
    if (!markPlaylistDownloading(playlist.id)) {
      return
    }
    setError(null)
    setNotice(null)
    try {
      const settings = await api.getSettings()
      if (!settings.ok) {
        unmarkPlaylistDownloading(playlist.id)
        setError(settings.error)
        return
      }
      const result = await api.downloadPlaylist({
        url,
        preset,
        directory: settings.data.downloadDirectory
      })
      if (result.ok) {
        if (result.data.created === 0) {
          unmarkPlaylistDownloading(playlist.id)
        }
        const details: string[] = []
        if (result.data.skipped > 0) {
          details.push(`${result.data.skipped} already downloaded`)
        }
        if ((result.data.skippedActive ?? 0) > 0) {
          details.push(`${result.data.skippedActive} already in progress`)
        }
        const detailText = details.length > 0 ? ` (${details.join('; ')})` : ''
        const queued =
          result.data.created === 0 ? 'nothing new to download' : `${result.data.created} videos queued`
        setNotice(
          `Playlist download started: ${queued}${detailText}. Track progress on the Downloads page.`
        )
      } else {
        unmarkPlaylistDownloading(playlist.id)
        setError(result.error)
      }
    } catch (err) {
      unmarkPlaylistDownloading(playlist.id)
      setError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err)
      })
    }
  }

  return (
    <section className="page page-home">
      <header className="page-heading">
        <p className="page-eyebrow">New download</p>
        <h1>Add download</h1>
        <p className="page-lede">
          Paste a link to inspect what is available, then choose a format to download.
        </p>
      </header>

      <form
        className="command-card"
        aria-busy={busy}
        onSubmit={(event) => {
          event.preventDefault()
          void handleInspect()
        }}
      >
        <label className="field command-field">
          <span>Media URL</span>
          <input
            id="media-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            aria-label="Media URL"
            autoComplete="off"
            spellCheck={false}
            required
          />
        </label>
        <div className="command-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || url.trim() === ''}>
            {busy ? 'Inspecting…' : 'Inspect'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy || url.trim() === ''}
            onClick={clearUrl}
          >
            Clear
          </button>
        </div>
      </form>

      {notice && (
        <div className="notice notice-success" role="status">
          <span>{notice}</span>
          {onNavigateDownloads && (
            <button type="button" className="btn btn-quiet" onClick={onNavigateDownloads}>
              Go to Downloads
            </button>
          )}
        </div>
      )}

      {error && <ErrorAlert error={error} />}

      {!inspection && !busy && !error && (
        <div className="home-hint">
          <p className="home-hint-title">Supported links</p>
          <p>
            YouTube videos and playlists, plus other sites supported by the bundled media engine.
            Only public, technically accessible media is supported.
          </p>
        </div>
      )}

      {inspection && inspection.kind === 'video' && (
        <MediaDetails
          media={inspection.media}
          isFormatDownloading={(formatId) => isDownloading(url, formatId)}
          onDownload={(format) => void handleDownload(format)}
        />
      )}

      {inspection && inspection.kind === 'playlist' && (
        <PlaylistCard
          key={inspection.playlist.id}
          playlist={inspection.playlist}
          active={isPlaylistActive(inspection.playlist.id)}
          downloads={downloads.filter((download) => download.playlistId === inspection.playlist.id)}
          onDownload={(preset) => void handleDownloadPlaylist(inspection.playlist, preset)}
        />
      )}
    </section>
  )
}

function MediaDetails({
  media,
  isFormatDownloading,
  onDownload
}: {
  media: MediaInfo
  isFormatDownloading: (formatId: string) => boolean
  onDownload: (format: MediaFormat) => void
}) {
  const meta: string[] = []
  if (media.uploader) {
    meta.push(media.uploader)
  }
  if (media.duration != null) {
    const duration = formatDuration(media.duration)
    if (duration) {
      meta.push(duration)
    }
  }
  if (media.website) {
    meta.push(media.website)
  }

  return (
    <article className="media-card">
      <div className="media-header">
        <MediaThumbnail
          src={media.thumbnail}
          alt=""
          imgClassName="media-thumbnail"
          fallbackClassName="media-thumbnail media-thumbnail-fallback"
        />
        <div className="media-heading">
          <p className="media-kind">Video</p>
          <h2>
            <bdi dir="auto">{media.title}</bdi>
          </h2>
          {meta.length > 0 && (
            <p className="media-meta">
              <bdi dir="auto">{meta.join(' · ')}</bdi>
            </p>
          )}
        </div>
      </div>

      <div className="section-divider" aria-hidden="true" />

      <div className="section-heading-row">
        <h3>Formats</h3>
        <span className="section-hint">Sorted by quality</span>
      </div>

      <div className="format-table">
        <div className="format-table-head" aria-hidden="true">
          <span>Format</span>
          <span>Action</span>
        </div>
        <ul className="format-list">
          {media.formats.map((format) => {
            const downloading = isFormatDownloading(format.id)
            return (
              <li key={format.id} className="format-item">
                <div className="format-info">
                  <span className="format-label">{format.label}</span>
                  <span className="format-details">
                    {format.hasVideo && format.resolution && <span>{format.resolution}</span>}
                    {format.videoCodec && <span>{format.videoCodec}</span>}
                    {format.audioCodec && <span>{format.audioCodec}</span>}
                    {format.filesize !== undefined && <span>{formatBytes(format.filesize)}</span>}
                  </span>
                </div>
                <button
                  type="button"
                  className={downloading ? 'btn btn-secondary' : 'btn btn-primary'}
                  disabled={downloading}
                  onClick={() => onDownload(format)}
                >
                  {downloading ? 'Downloading' : 'Download'}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </article>
  )
}

const PRESETS: ReadonlyArray<{ value: PlaylistFormat; label: string }> = [
  { value: 'best', label: 'Best' },
  { value: '1080', label: '1080p' },
  { value: '720', label: '720p' },
  { value: '480', label: '480p' },
  { value: '360', label: '360p' },
  { value: 'audio', label: 'Audio' }
]

function PlaylistCard({
  playlist,
  active,
  downloads,
  onDownload
}: {
  playlist: PlaylistInfo
  active: boolean
  downloads: Download[]
  onDownload: (preset: PlaylistFormat) => void
}) {
  const [preset, setPreset] = useState<PlaylistFormat>('best')
  const meta: string[] = []
  if (playlist.website) {
    meta.push(playlist.website)
  }
  meta.push(`${playlist.entries.length} video${playlist.entries.length === 1 ? '' : 's'}`)

  const latest = downloads.reduce<Download | undefined>(
    (current, download) => (!current || download.createdAt >= current.createdAt ? download : current),
    undefined
  )
  const runId = latest?.playlistRunId
  const runDownloads = runId
    ? downloads.filter((download) => download.playlistRunId === runId)
    : downloads
  const total = latest?.playlistCount ?? playlist.entries.length
  const skipped = latest?.playlistSkipped ?? 0
  const completed =
    runDownloads.filter((download) => download.status === 'completed').length + skipped
  const activeCredit = runDownloads
    .filter((download) => download.status === 'downloading' || download.status === 'processing')
    .reduce((sum, download) => sum + (download.progress.percent ?? 0) / 100, 0)
  const overall =
    total > 0 ? Math.min(100, Math.round(((completed + activeCredit) / total) * 100)) : 0

  return (
    <article className="media-card">
      <div className="media-header">
        <MediaThumbnail
          src={playlist.thumbnail}
          alt=""
          imgClassName="media-thumbnail"
          fallbackClassName="media-thumbnail media-thumbnail-fallback"
        />
        <div className="media-heading">
          <p className="media-kind">Playlist</p>
          <h2>
            <bdi dir="auto">{playlist.title}</bdi>
          </h2>
          {meta.length > 0 && (
            <p className="media-meta">
              <bdi dir="auto">{meta.join(' · ')}</bdi>
            </p>
          )}
        </div>
      </div>

      <div className="section-divider" aria-hidden="true" />

      <div className="section-heading-row">
        <h3>Playlist quality</h3>
        <span className="section-hint">Applied to every video</span>
      </div>

      <div className="playlist-presets" role="radiogroup" aria-label="Playlist quality">
        {PRESETS.map((option) => (
          <label
            key={option.value}
            className={preset === option.value ? 'playlist-preset selected' : 'playlist-preset'}
          >
            <input
              type="radio"
              name="playlist-preset"
              value={option.value}
              checked={preset === option.value}
              onChange={() => setPreset(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>

      {active ? (
        <div className="playlist-download-progress">
          <ProgressBar
            percent={overall}
            status="downloading"
            ariaLabel={`${playlist.title} download progress`}
            valueText={`${completed} of ${total} videos, ${overall}%`}
          />
          <span className="progress-label">
            {completed} of {total} videos · {overall}%
            {skipped > 0 ? ` · ${skipped} skipped` : ''}
          </span>
        </div>
      ) : (
        <div className="playlist-action-row">
          <button type="button" className="btn btn-primary" disabled={active} onClick={() => onDownload(preset)}>
            Download playlist
          </button>
        </div>
      )}
    </article>
  )
}
