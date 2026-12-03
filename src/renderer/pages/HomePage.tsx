import { useState } from 'react'
import type { AppError } from '../../shared/types/errors'
import type { PlaylistFormat } from '../../shared/types/download'
import type { Download } from '../../shared/types/download'
import type { InspectionResult, MediaFormat, MediaInfo, PlaylistInfo } from '../../shared/types/media'
import { formatBytes, formatDuration } from '../../shared/utils/format'
import { ErrorAlert } from '../components/ErrorAlert'
import { MediaThumbnail } from '../components/MediaThumbnail'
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
  const captureStatus = busy
    ? 'Scanning source'
    : inspection
      ? 'Signal locked'
      : error
        ? 'Signal error'
        : 'Awaiting signal'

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
        message: err instanceof Error ? err.message : String(err),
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
        directory: settings.data.downloadDirectory,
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
        message: err instanceof Error ? err.message : String(err),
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
        directory: settings.data.downloadDirectory,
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
          result.data.created === 0
            ? 'nothing new to download'
            : `${result.data.created} videos queued`
        setNotice(`Playlist download started: ${queued}${detailText}. Track progress on the Downloads page.`)
      } else {
        unmarkPlaylistDownloading(playlist.id)
        setError(result.error)
      }
    } catch (err) {
      unmarkPlaylistDownloading(playlist.id)
      setError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  return (
    <section className="page home-page">
      <header className="home-hero">
        <div className="home-hero-copy">
          <span className="page-eyebrow">Media ingest / local</span>
          <h1>EasyDownload</h1>
          <p className="home-lede">
            Route a link into the console. Choose the signal. Keep the file.
          </p>
        </div>
        <div className="signal-monitor" aria-hidden="true">
          {Array.from({ length: 16 }, (_, index) => (
            <span key={index} style={{ height: `${18 + ((index * 17) % 38)}%` }} />
          ))}
        </div>
      </header>

      <form
        className="capture-panel"
        onSubmit={(event) => {
          event.preventDefault()
          void handleInspect()
        }}
      >
        <div className="capture-panel-head">
          <span className="panel-code">Input 01</span>
          <span className="capture-panel-label">Source URL</span>
          <span className="capture-ready">{captureStatus}</span>
        </div>
        <div className="field-group">
          <label className="field capture-field">
            <span>Media URL</span>
            <input
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/watch?v=..."
              aria-label="Media URL"
              required
            />
          </label>
          <button type="submit" className="btn primary" disabled={busy || url.trim() === ''}>
            {busy ? 'Inspecting…' : 'Inspect'}
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={busy || url.trim() === ''}
            onClick={clearUrl}
          >
            Clear
          </button>
        </div>
        <p className="capture-hint">
          Paste a video, playlist, or audio link. Formats are read before anything is written to
          disk.
        </p>
      </form>

      {!inspection && (
        <section className="workflow-strip" aria-label="How EasyDownload works">
          <div className="workflow-step">
            <span className="workflow-index">01</span>
            <div>
              <h2>Source</h2>
              <p>Paste a video, audio, or playlist URL into the input channel.</p>
            </div>
          </div>
          <span className="workflow-link" aria-hidden="true" />
          <div className="workflow-step">
            <span className="workflow-index">02</span>
            <div>
              <h2>Signal</h2>
              <p>Read the available formats, codecs, and file sizes before choosing.</p>
            </div>
          </div>
          <span className="workflow-link" aria-hidden="true" />
          <div className="workflow-step">
            <span className="workflow-index">03</span>
            <div>
              <h2>Archive</h2>
              <p>Transfer to your local folder, then convert or open it from the log.</p>
            </div>
          </div>
        </section>
      )}

      {notice && (
        <div
          className='notice'
          role='status'>
          {notice}
          {onNavigateDownloads && (
            <button type="button" className="btn primary" onClick={onNavigateDownloads}>
              Go to Downloads
            </button>
          )}
        </div>
      )}

      {error && <ErrorAlert error={error} />}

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
  onDownload,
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
    <article className="media-card source-panel">
      <div className="panel-head">
        <span className="panel-code">Source / locked</span>
        <span className="panel-code panel-code-muted">{media.website ?? 'Media'}</span>
      </div>
      <div className="media-header">
        <MediaThumbnail
          src={media.thumbnail}
          alt=""
          imgClassName="media-thumbnail"
          fallbackClassName="media-thumbnail media-thumbnail-fallback"
        />
        <div className="media-heading">
          <span className="media-kind">Video source</span>
          <h2>{media.title}</h2>
          {meta.length > 0 && <p className="media-meta">{meta.join(' · ')}</p>}
        </div>
      </div>

      <div className="panel-section-head">
        <h3>Formats</h3>
        <span className="panel-code panel-code-muted">
          {media.formats.length.toString().padStart(2, '0')}{' '}
          {media.formats.length === 1 ? 'channel' : 'channels'}
        </span>
      </div>
      <ul className="format-list">
        {media.formats.map((format, index) => {
          const downloading = isFormatDownloading(format.id)
          return (
            <li
              key={format.id}
              className="format-item"
              data-kind={format.hasVideo ? 'video' : 'audio'}
            >
              <span className="format-channel" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="format-info">
                <span className="format-label">{format.label}</span>
                <span className="format-details">
                  <span className="format-kind">{format.hasVideo ? 'Video' : 'Audio'}</span>
                  {format.hasVideo && format.resolution && <span>{format.resolution}</span>}
                  {format.videoCodec && <span>{format.videoCodec}</span>}
                  {format.audioCodec && <span>{format.audioCodec}</span>}
                  {format.filesize !== undefined && <span>{formatBytes(format.filesize)}</span>}
                </span>
              </div>
              <button
                type="button"
                className="btn primary"
                disabled={downloading}
                aria-label={downloading ? `Downloading ${format.label}` : `Download ${format.label}`}
                onClick={() => onDownload(format)}
              >
                {downloading ? 'Downloading' : 'Download'}
              </button>
            </li>
          )
        })}
      </ul>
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
  onDownload,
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
    .filter(
      (download) => download.status === 'downloading' || download.status === 'processing'
    )
    .reduce((sum, download) => sum + (download.progress.percent ?? 0) / 100, 0)
  const overall =
    total > 0 ? Math.min(100, Math.round(((completed + activeCredit) / total) * 100)) : 0

  return (
    <article className="media-card source-panel playlist-panel">
      <div className="panel-head">
        <span className="panel-code">Source / playlist</span>
        <span className="panel-code panel-code-muted">
          {playlist.entries.length} {playlist.entries.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>
      <div className="media-header">
        <MediaThumbnail
          src={playlist.thumbnail}
          alt=""
          imgClassName="media-thumbnail"
          fallbackClassName="media-thumbnail media-thumbnail-fallback"
        />
        <div className="media-heading">
          <span className="media-kind">Playlist source</span>
          <h2>{playlist.title}</h2>
          {meta.length > 0 && <p className="media-meta">{meta.join(' · ')}</p>}
        </div>
      </div>

      <div className="panel-section-head">
        <h3>Playlist quality</h3>
        <span className="panel-code panel-code-muted">Signal routing</span>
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
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${overall}%` }} />
          </div>
          <span className="progress-label">
            {completed} of {total} videos · {overall}%{skipped > 0 ? ` · ${skipped} skipped` : ''}
          </span>
        </div>
      ) : (
        <div className="playlist-actions">
          <button
            type="button"
            className="btn primary"
            disabled={active}
            onClick={() => onDownload(preset)}
          >
            Download playlist
          </button>
        </div>
      )}
    </article>
  )
}
