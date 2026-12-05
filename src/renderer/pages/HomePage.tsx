import { useState } from 'react'
import type { AppError } from '../../shared/types/errors'
import type { PlaylistFormat } from '../../shared/types/download'
import type { Download } from '../../shared/types/download'
import type { InspectionResult, MediaFormat, MediaInfo, PlaylistInfo } from '../../shared/types/media'
import { formatBytes, formatDuration } from '../../shared/utils/format'
import type { TranslationKey } from '../../shared/i18n'
import { ErrorAlert } from '../components/ErrorAlert'
import { MediaThumbnail } from '../components/MediaThumbnail'
import { ProgressBar } from '../components/ProgressBar'
import { useDownloadsData } from '../state/downloadState'
import { useMediaDownloader } from '../hooks/useMediaDownloader'
import { useHomeState } from '../state/homeState'
import { useTranslation } from '../state/preferencesState'

export function HomePage({ onNavigateDownloads }: { onNavigateDownloads?: () => void }) {
  const api = useMediaDownloader()
  const { t } = useTranslation()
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
        setNotice(t('home.downloadStarted'))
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
          details.push(
            t('home.playlistAlreadyDownloaded', { count: result.data.skipped })
          )
        }
        if ((result.data.skippedActive ?? 0) > 0) {
          details.push(
            t('home.playlistAlreadyInProgress', {
              count: result.data.skippedActive ?? 0
            })
          )
        }
        const detailText =
          details.length > 0
            ? t('home.playlistDetails', {
                details: details.join(t('home.detailsSeparator'))
              })
            : ''
        const queued =
          result.data.created === 0
            ? t('home.playlistNothingNew')
            : t('home.playlistQueued', { count: result.data.created })
        setNotice(
          t('home.playlistStarted', {
            queued,
            details: detailText
          })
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
        <p className="page-eyebrow">{t('home.pageEyebrow')}</p>
        <h1>{t('section.home')}</h1>
        <p className="page-lede">{t('home.pageLede')}</p>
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
          <span>{t('home.mediaUrl')}</span>
          <input
            id="media-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            aria-label={t('home.mediaUrl')}
            autoComplete="off"
            spellCheck={false}
            required
          />
        </label>
        <div className="command-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || url.trim() === ''}>
            {busy ? t('common.inspecting') : t('common.inspect')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy || url.trim() === ''}
            onClick={clearUrl}
          >
            {t('common.clear')}
          </button>
        </div>
      </form>

      {notice && (
        <div className="notice notice-success" role="status">
          <span>{notice}</span>
          {onNavigateDownloads && (
            <button type="button" className="btn btn-quiet" onClick={onNavigateDownloads}>
              {t('home.goToDownloads')}
            </button>
          )}
        </div>
      )}

      {error && <ErrorAlert error={error} />}

      {!inspection && !busy && !error && (
        <div className="home-hint">
          <p className="home-hint-title">{t('home.supportedLinks')}</p>
          <p>{t('home.supportedLinksBody')}</p>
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
  const { t } = useTranslation()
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
          <p className="media-kind">{t('home.videoKind')}</p>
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
        <h3>{t('home.formats')}</h3>
        <span className="section-hint">{t('home.sortedByQuality')}</span>
      </div>

      <div className="format-table">
        <div className="format-table-head" aria-hidden="true">
          <span>{t('home.formatColumn')}</span>
          <span>{t('home.actionColumn')}</span>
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
                  {downloading ? t('common.downloading') : t('common.download')}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </article>
  )
}

const PRESETS: ReadonlyArray<{
  value: PlaylistFormat
  labelKey?: TranslationKey
  label?: string
}> = [
  { value: 'best', labelKey: 'home.presetBest' },
  { value: '1080', label: '1080p' },
  { value: '720', label: '720p' },
  { value: '480', label: '480p' },
  { value: '360', label: '360p' },
  { value: 'audio', labelKey: 'home.presetAudio' }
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
  const { t } = useTranslation()
  const [preset, setPreset] = useState<PlaylistFormat>('best')
  const meta: string[] = []
  if (playlist.website) {
    meta.push(playlist.website)
  }
  meta.push(
    playlist.entries.length === 1
      ? t('home.videoCountOne', { count: playlist.entries.length })
      : t('home.videoCountOther', { count: playlist.entries.length })
  )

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
          <p className="media-kind">{t('home.playlistKind')}</p>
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
        <h3>{t('home.playlistQuality')}</h3>
        <span className="section-hint">{t('home.appliedToEveryVideo')}</span>
      </div>

      <div className="playlist-presets" role="radiogroup" aria-label={t('home.playlistQuality')}>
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
            <span>
              {option.labelKey ? t(option.labelKey) : option.label}
            </span>
          </label>
        ))}
      </div>

      {active ? (
        <div className="playlist-download-progress">
          <ProgressBar
            percent={overall}
            status="downloading"
            ariaLabel={t('progress.download', { title: playlist.title })}
            valueText={t('playlist.progressValue', {
              completed,
              total,
              percent: overall
            })}
          />
          <span className="progress-label">
            {t('playlist.progressLabel', { completed, total, percent: overall })}
            {skipped > 0 ? t('playlist.skippedSuffix', { count: skipped }) : ''}
          </span>
        </div>
      ) : (
        <div className="playlist-action-row">
          <button type="button" className="btn btn-primary" disabled={active} onClick={() => onDownload(preset)}>
            {t('home.downloadPlaylist')}
          </button>
        </div>
      )}
    </article>
  )
}
