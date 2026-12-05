import { useEffect, useState } from 'react'
import type { Conversion, ConversionStartOptions } from '../../shared/types/conversion'
import type { AppError } from '../../shared/types/errors'
import type { IpcResult } from '../../shared/types/ipc'
import type { Download, DownloadStatus } from '../../shared/types/download'
import { ConversionControl } from '../components/ConversionControl'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ContextMenu } from '../components/ContextMenu'
import type { ContextMenuItem } from '../components/ContextMenu'
import { EmptyState } from '../components/EmptyState'
import { ErrorAlert } from '../components/ErrorAlert'
import { MediaThumbnail } from '../components/MediaThumbnail'
import { ProgressBar } from '../components/ProgressBar'
import { StatusBadge } from '../components/StatusBadge'
import { useToast } from '../components/ToastProvider'
import { hasTerminalStatus, useDownloadsData, useDownloadMeta } from '../state/downloadState'
import { useMediaDownloader } from '../hooks/useMediaDownloader'
import { useLocale, useTranslation } from '../state/preferencesState'
import { formatBytes, formatDate, formatDuration } from '../../shared/utils/format'
import type { TranslationKey } from '../../shared/i18n'
import { groupByDay } from '../utils/history'

export type DownloadSection = 'downloads' | 'queue' | 'completed' | 'cancelled' | 'failed'

const SECTION_DEFINITIONS: Record<
  DownloadSection,
  {
    title: TranslationKey
    eyebrow: TranslationKey
    description: TranslationKey
    statuses: DownloadStatus[] | null
    emptyMessage: TranslationKey
  }
> = {
  downloads: {
    title: 'section.downloads',
    eyebrow: 'downloads.eyebrowLibrary',
    description: 'downloads.description',
    statuses: null,
    emptyMessage: 'downloads.empty'
  },
  queue: {
    title: 'section.queue',
    eyebrow: 'downloads.eyebrowActiveWork',
    description: 'downloads.queueDescription',
    statuses: ['queued', 'inspecting', 'downloading', 'processing', 'paused'],
    emptyMessage: 'downloads.queueEmpty'
  },
  completed: {
    title: 'section.completed',
    eyebrow: 'downloads.eyebrowLibrary',
    description: 'downloads.completedDescription',
    statuses: ['completed'],
    emptyMessage: 'downloads.completedEmpty'
  },
  cancelled: {
    title: 'section.cancelled',
    eyebrow: 'downloads.eyebrowLibrary',
    description: 'downloads.cancelledDescription',
    statuses: ['cancelled'],
    emptyMessage: 'downloads.cancelledEmpty'
  },
  failed: {
    title: 'section.failed',
    eyebrow: 'downloads.eyebrowLibrary',
    description: 'downloads.failedDescription',
    statuses: ['failed'],
    emptyMessage: 'downloads.failedEmpty'
  }
}

const TERMINAL_STATUSES: DownloadStatus[] = ['completed', 'failed', 'cancelled']
const GROUPED_SECTIONS: ReadonlySet<DownloadSection> = new Set([
  'downloads',
  'completed',
  'cancelled',
  'failed'
])

type ConfirmState =
  | { kind: 'delete'; download: Download }
  | { kind: 'clearHistory' }
  | { kind: 'clearQueue' }

interface MenuState {
  x: number
  y: number
  download: Download
}

export function DownloadsPage({ section }: { section: DownloadSection }) {
  const api = useMediaDownloader()
  const { t, locale } = useLocale()
  const { pushToast } = useToast()
  const { downloads, replaceDownloads } = useDownloadsData()
  const { error: loadError, loaded } = useDownloadMeta()
  const [conversions, setConversions] = useState<Record<string, Conversion>>({})
  const [startingConversions, setStartingConversions] = useState<ReadonlySet<string>>(new Set())
  const [error, setError] = useState<AppError | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const result = await api.listConversions()
        if (cancelled) return
        if (result.ok) {
          setConversions((previous) => {
            const next = { ...previous }
            for (const conversion of result.data) {
              next[conversion.id] = conversion
            }
            return next
          })
        } else {
          setError(result.error)
        }
      } catch (err) {
        if (cancelled) return
        setError({
          code: 'UnknownError',
          message: err instanceof Error ? err.message : String(err)
        })
      }
    })()

    const unsubscribe = api.onConversionStateChange((conversion) => {
      setConversions((previous) => ({ ...previous, [conversion.id]: conversion }))
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [api])

  async function runAction(action: () => Promise<IpcResult<unknown>>): Promise<boolean> {
    try {
      const result = await action()
      if (!result.ok) {
        setError(result.error)
        return false
      }
      return true
    } catch (err) {
      setError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err)
      })
      return false
    }
  }

  const handleCancel = (download: Download) => runAction(() => api.cancelDownload(download.id))

  const handleCancelPlaylist = (playlistId: string) =>
    runAction(() => api.cancelPlaylist(playlistId))

  const handlePause = (download: Download) => runAction(() => api.pauseDownload(download.id))

  const handleResume = (download: Download) => runAction(() => api.resumeDownload(download.id))

  const handleRetry = (download: Download) => runAction(() => api.retryDownload(download.id))

  const handleOpenConversion = (path: string) => runAction(() => api.openFile(path))

  const handleOpenFileLocation = (path: string) => runAction(() => api.openFileLocation(path))

  async function performDelete(download: Download) {
    setConfirm(null)
    const ok = await runAction(async () => {
      const result = await api.deleteDownload(download.id)
      if (!result.ok) {
        return result
      }
      if (download.destination) {
        setConversions((previous) => {
          const next = { ...previous }
          for (const [id, conversion] of Object.entries(next)) {
            if (conversion.input === download.destination) {
              delete next[id]
            }
          }
          return next
        })
      }
      return result
    })
    if (ok) {
      pushToast(t('downloads.toastRemoved'))
    }
  }

  const handleOpenFile = (download: Download) => {
    if (!download.destination) return
    void runAction(() => api.openFile(download.destination!))
  }

  async function handleStartConversion(
    download: Download,
    options: Omit<ConversionStartOptions, 'input'>
  ) {
    const input = download.destination
    if (!input) return
    if (startingConversions.has(input)) return
    setStartingConversions((previous) => new Set(previous).add(input))
    try {
      await runAction(() =>
        api.startConversion({
          ...options,
          input,
          title: download.title,
          thumbnail: download.thumbnail,
          duration: download.duration ?? undefined
        })
      )
    } finally {
      setStartingConversions((previous) => {
        const next = new Set(previous)
        next.delete(input)
        return next
      })
    }
  }

  const handleCancelConversion = (id: string) => runAction(() => api.cancelConversion(id))

  async function performClearQueue() {
    setConfirm(null)
    try {
      const result = await api.clearQueue()
      if (!result.ok) {
        setError(result.error)
        return
      }
      replaceDownloads(result.data)
      pushToast(t('downloads.toastQueueCleared'))
    } catch (err) {
      setError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err)
      })
    }
  }

  async function performClearHistory() {
    setConfirm(null)
    const result = await api.clearHistory()
    if (!result.ok) {
      setError(result.error)
      return
    }
    replaceDownloads(result.data)
    setConversions({})
    pushToast(t('downloads.toastHistoryCleared'))
  }

  const downloadListProps = {
    conversions,
    startingConversions,
    playlistProgress: downloads,
    onCancel: (item: Download) => void handleCancel(item),
    onCancelPlaylist: (playlistId: string) => void handleCancelPlaylist(playlistId),
    onDelete: (item: Download) => setConfirm({ kind: 'delete', download: item }),
    onPause: (item: Download) => void handlePause(item),
    onResume: (item: Download) => void handleResume(item),
    onRetry: (item: Download) => void handleRetry(item),
    onOpenFile: (item: Download) => void handleOpenFile(item),
    onOpenFileLocation: (path: string) => void handleOpenFileLocation(path),
    onStartConversion: (item: Download, options: Omit<ConversionStartOptions, 'input'>) =>
      void handleStartConversion(item, options),
    onCancelConversion: (id: string) => void handleCancelConversion(id),
    onOpenConversion: (path: string) => void handleOpenConversion(path),
    onOpenMenu: (item: Download, x: number, y: number) => setMenu({ x, y, download: item })
  }
  const definition = SECTION_DEFINITIONS[section]
  const statuses = definition.statuses
  const items =
    statuses === null
      ? downloads
      : downloads.filter((download) => statuses.includes(download.status))
  const groups = GROUPED_SECTIONS.has(section) ? groupByDay(items, Date.now(), locale) : undefined
  const hasHistory = hasTerminalStatus(downloads)
  const hasQueuedDownloads = downloads.some((download) => download.status === 'queued')
  const alerts = (
    <>
      {loadError && <ErrorAlert error={loadError} />}
      {error && <ErrorAlert error={error} />}
    </>
  )

  const confirmDialog = confirm ? (
    <ConfirmDialog
      open
      title={
        confirm.kind === 'delete'
          ? t('downloads.confirmRemoveTitle')
          : confirm.kind === 'clearHistory'
            ? t('downloads.confirmClearHistoryTitle')
            : t('downloads.confirmClearQueueTitle')
      }
      description={
        confirm.kind === 'delete'
          ? t('downloads.confirmRemoveDescription', {
              title: confirm.download.title ?? confirm.download.url
            })
          : confirm.kind === 'clearHistory'
            ? t('downloads.confirmClearHistoryDescription')
            : t('downloads.confirmClearQueueDescription')
      }
      confirmLabel={
        confirm.kind === 'delete'
          ? t('downloads.confirmRemoveAction')
          : confirm.kind === 'clearHistory'
            ? t('downloads.confirmClearHistoryAction')
            : t('downloads.confirmClearQueueAction')
      }
      onCancel={() => setConfirm(null)}
      onConfirm={() => {
        if (confirm.kind === 'delete') {
          void performDelete(confirm.download)
        } else if (confirm.kind === 'clearHistory') {
          void performClearHistory()
        } else {
          void performClearQueue()
        }
      }}
    />
  ) : null

  const contextMenu = menu ? (
    <ContextMenu
      x={menu.x}
      y={menu.y}
      items={contextItems(menu.download, downloadListProps, t)}
      onClose={() => setMenu(null)}
    />
  ) : null

  return (
    <section className="page page-downloads">
      <header className="page-heading page-heading-row">
        <div>
          <p className="page-eyebrow">{t(definition.eyebrow)}</p>
          <h1>{t(definition.title)}</h1>
          <p className="page-lede">{t(definition.description)}</p>
        </div>
        <div className="page-heading-actions">
          {section === 'downloads' && hasHistory && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setConfirm({ kind: 'clearHistory' })}
            >
              {t('downloads.clearHistory')}
            </button>
          )}
          {section === 'queue' && hasQueuedDownloads && (
            <button
              type="button"
              className="btn btn-secondary"
              title={t('downloads.clearQueueHint')}
              onClick={() => setConfirm({ kind: 'clearQueue' })}
            >
              {t('downloads.clearQueue')}
            </button>
          )}
        </div>
      </header>

      {alerts}

      {!loaded ? (
        <div className="list-loading" aria-busy="true">
          <span className="list-loading-label">{t('downloads.loading')}</span>
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState message={t(definition.emptyMessage)} />
      ) : groups ? (
        groups.map((group) => (
          <div key={group.key} className="history-day-group">
            <h3 className="history-day-label">{group.label}</h3>
            <DownloadList {...downloadListProps} downloads={group.entries} />
          </div>
        ))
      ) : (
        <DownloadList {...downloadListProps} downloads={items} />
      )}

      {confirmDialog}
      {contextMenu}
    </section>
  )
}

function contextItems(
  download: Download,
  props: Pick<
    DownloadListProps,
    | 'onPause'
    | 'onResume'
    | 'onCancel'
    | 'onRetry'
    | 'onOpenFile'
    | 'onOpenFileLocation'
    | 'onDelete'
  >,
  t: (key: TranslationKey) => string
): ContextMenuItem[] {
  const items: ContextMenuItem[] = []
  if (canPause(download)) {
    items.push({ label: t('common.pause'), onSelect: () => props.onPause(download) })
  }
  if (download.status === 'paused') {
    items.push({ label: t('common.resume'), onSelect: () => props.onResume(download) })
  }
  if (canCancel(download)) {
    items.push({ label: t('common.cancel'), onSelect: () => props.onCancel(download) })
  }
  if (canRetry(download)) {
    items.push({ label: t('common.retry'), onSelect: () => props.onRetry(download) })
  }
  if (download.status === 'completed' && download.destination) {
    items.push(
      { label: t('common.openFile'), onSelect: () => props.onOpenFile(download) },
      {
        label: t('common.openFileLocation'),
        onSelect: () => props.onOpenFileLocation(download.destination!)
      }
    )
  }
  if (canDelete(download)) {
    items.push({ label: t('common.delete'), danger: true, onSelect: () => props.onDelete(download) })
  }
  return items
}

interface DownloadListProps {
  downloads: Download[]
  conversions: Record<string, Conversion>
  startingConversions: ReadonlySet<string>
  playlistProgress: Download[]
  onCancel: (download: Download) => void
  onCancelPlaylist: (playlistId: string) => void
  onDelete: (download: Download) => void
  onPause: (download: Download) => void
  onResume: (download: Download) => void
  onRetry: (download: Download) => void
  onOpenFile: (download: Download) => void
  onOpenFileLocation: (path: string) => void
  onStartConversion: (download: Download, options: Omit<ConversionStartOptions, 'input'>) => void
  onCancelConversion: (id: string) => void
  onOpenConversion: (path: string) => void
  onOpenMenu: (download: Download, x: number, y: number) => void
}

interface PlaylistGroupEntry {
  key: string
  playlistId?: string
  playlistTitle?: string
  items: Download[]
}

interface PlaylistProgress {
  completed: number
  total: number
  skipped: number
  activeCredit: number
  runId?: string
}

function playlistProgressById(downloads: Download[]): Map<string, PlaylistProgress> {
  const byPlaylist = new Map<string, Download[]>()
  for (const download of downloads) {
    if (!download.playlistId) {
      continue
    }
    const items = byPlaylist.get(download.playlistId) ?? []
    items.push(download)
    byPlaylist.set(download.playlistId, items)
  }

  const progress = new Map<string, PlaylistProgress>()
  for (const [playlistId, items] of byPlaylist) {
    const latest = items.reduce((current, download) =>
      download.createdAt >= current.createdAt ? download : current
    )
    const runId = latest.playlistRunId
    const runItems = runId ? items.filter((download) => download.playlistRunId === runId) : items
    const total = latest.playlistCount ?? runItems.length
    const skipped = latest.playlistSkipped ?? 0
    const completed =
      runItems.filter((download) => download.status === 'completed').length + skipped
    const activeCredit = runItems
      .filter(
        (download) => download.status === 'downloading' || download.status === 'processing'
      )
      .reduce((sum, download) => sum + (download.progress.percent ?? 0) / 100, 0)
    progress.set(playlistId, {
      completed,
      total,
      skipped,
      activeCredit,
      runId: latest.playlistRunId
    })
  }
  return progress
}

function groupByPlaylist(downloads: Download[]): PlaylistGroupEntry[] {
  const playlists = new Map<string, PlaylistGroupEntry>()
  const groups: PlaylistGroupEntry[] = []
  for (const download of downloads) {
    if (!download.playlistId) {
      groups.push({ key: download.id, items: [download] })
      continue
    }
    let group = playlists.get(download.playlistId)
    if (!group) {
      group = {
        key: download.playlistId,
        playlistId: download.playlistId,
        playlistTitle: download.playlistTitle,
        items: []
      }
      playlists.set(download.playlistId, group)
      groups.push(group)
    }
    if (!group.playlistTitle && download.playlistTitle) {
      group.playlistTitle = download.playlistTitle
    }
    group.items.push(download)
  }
  for (const group of groups) {
    if (group.playlistId) {
      group.items.sort(
        (a, b) =>
          (a.playlistIndex ?? Number.MAX_SAFE_INTEGER) -
          (b.playlistIndex ?? Number.MAX_SAFE_INTEGER)
      )
    }
  }
  return groups
}

function DownloadList({
  downloads,
  playlistProgress,
  onCancelPlaylist,
  ...props
}: DownloadListProps) {
  const progressById = playlistProgressById(playlistProgress)
  const ownProgressById = playlistProgressById(downloads)
  return (
    <ul className="download-list">
      {groupByPlaylist(downloads).map((group) => {
        const global = progressById.get(group.playlistId ?? '')
        const own = ownProgressById.get(group.playlistId ?? '')
        const runIds = new Set(
          group.items
            .map((download) => download.playlistRunId)
            .filter((runId): runId is string => runId !== undefined)
        )
        const progress =
          global && (!global.runId || runIds.has(global.runId)) ? global : own
        return group.playlistId ? (
          <PlaylistGroup
            key={group.key}
            group={group}
            progress={progress}
            onCancelPlaylist={onCancelPlaylist}
            {...props}
          />
        ) : (
          <DownloadListItem key={group.key} download={group.items[0]!} {...props} />
        )
      })}
    </ul>
  )
}

function PlaylistGroup({
  group,
  progress,
  onCancelPlaylist,
  ...props
}: {
  group: PlaylistGroupEntry
  progress?: PlaylistProgress
  onCancelPlaylist: (playlistId: string) => void
} & Omit<DownloadListProps, 'downloads' | 'onCancelPlaylist' | 'playlistProgress'>) {
  const { t } = useTranslation()
  const fallbackTitle = t('playlist.fallback')
  const total = progress?.total || group.items[0]?.playlistCount || group.items.length
  const completed = progress?.completed ?? 0
  const skipped = progress?.skipped ?? 0
  const activeCredit =
    progress?.activeCredit ??
    group.items
      .filter((download) => download.status === 'downloading' || download.status === 'processing')
      .reduce((sum, download) => sum + (download.progress.percent ?? 0) / 100, 0)
  const overall =
    total > 0 ? Math.min(100, Math.round(((completed + activeCredit) / total) * 100)) : 0
  const hasActive = group.items.some((download) => canCancel(download))
  return (
    <li className="playlist-group">
      <div className="playlist-group-header">
        <div className="playlist-group-heading">
          <span className="playlist-group-title" title={group.playlistTitle ?? fallbackTitle}>
            <bdi dir="auto">{group.playlistTitle ?? fallbackTitle}</bdi>
          </span>
          <span className="playlist-group-count">
            {t('playlist.progressLabel', { completed, total, percent: overall })}
            {skipped > 0 ? t('playlist.skippedSuffix', { count: skipped }) : ''}
          </span>
        </div>
        {hasActive && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onCancelPlaylist(group.playlistId!)}
          >
            {t('downloads.cancelPlaylist')}
          </button>
        )}
      </div>
      <div className="playlist-group-progress">
        <ProgressBar
          percent={overall}
          status={hasActive ? 'downloading' : 'completed'}
          ariaLabel={t('progress.playlist', { title: group.playlistTitle ?? fallbackTitle })}
          valueText={t('playlist.progressValue', { completed, total, percent: overall })}
        />
      </div>
      <ul className="download-list download-list-nested">
        {group.items.map((download) => (
          <DownloadListItem key={download.id} download={download} {...props} />
        ))}
      </ul>
    </li>
  )
}

interface DownloadListItemProps {
  download: Download
  conversions: Record<string, Conversion>
  startingConversions: ReadonlySet<string>
  onCancel: (download: Download) => void
  onDelete: (download: Download) => void
  onPause: (download: Download) => void
  onResume: (download: Download) => void
  onRetry: (download: Download) => void
  onOpenFile: (download: Download) => void
  onOpenFileLocation: (path: string) => void
  onStartConversion: (download: Download, options: Omit<ConversionStartOptions, 'input'>) => void
  onCancelConversion: (id: string) => void
  onOpenConversion: (path: string) => void
  onOpenMenu: (download: Download, x: number, y: number) => void
}

function DownloadListItem({
  download,
  conversions,
  startingConversions,
  onCancel,
  onDelete,
  onPause,
  onResume,
  onRetry,
  onOpenFile,
  onOpenFileLocation,
  onStartConversion,
  onCancelConversion,
  onOpenConversion,
  onOpenMenu
}: DownloadListItemProps) {
  const { t } = useTranslation()
  const conversion = latestConversionFor(conversions, download.destination)
  return (
    <li
      className="download-item"
      data-status={download.status}
      onContextMenu={(event) => {
        event.preventDefault()
        onOpenMenu(download, event.clientX, event.clientY)
      }}
    >
      <div className="download-header">
        <DownloadThumbnail download={download} />
        <div className="download-main">
          <div className="download-title-row">
            <span className="download-title" title={download.title ?? download.url}>
              <bdi dir="auto">{download.title ?? download.url}</bdi>
            </span>
            <StatusBadge status={download.status} />
          </div>
          <span className="download-source">
            <bdi dir="ltr">{sourceLabel(download.url)}</bdi>
          </span>
        </div>
        <div className="download-actions">
          {canPause(download) && (
            <button type="button" className="btn btn-quiet" onClick={() => onPause(download)}>
              {t('common.pause')}
            </button>
          )}
          {download.status === 'paused' && (
            <button type="button" className="btn btn-quiet" onClick={() => onResume(download)}>
              {t('common.resume')}
            </button>
          )}
          {canCancel(download) && (
            <button type="button" className="btn btn-quiet" onClick={() => onCancel(download)}>
              {t('common.cancel')}
            </button>
          )}
          {canRetry(download) && (
            <button type="button" className="btn btn-quiet" onClick={() => onRetry(download)}>
              {t('common.retry')}
            </button>
          )}
          {download.status === 'completed' && download.destination && (
            <>
              <button type="button" className="btn btn-quiet" onClick={() => onOpenFile(download)}>
                {t('common.openFile')}
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => onOpenFileLocation(download.destination!)}
              >
                {t('common.openFileLocation')}
              </button>
            </>
          )}
          {canDelete(download) && (
            <button type="button" className="btn btn-quiet" onClick={() => onDelete(download)}>
              {t('common.delete')}
            </button>
          )}
        </div>
      </div>

      <DownloadProgressBar download={download} />

      {download.status === 'completed' &&
        download.fileName &&
        download.fileSize !== undefined && (
          <p className="download-meta">
            <bdi dir="auto" title={download.fileName}>
              {download.fileName}
            </bdi>{' '}
            · {formatBytes(download.fileSize)}
          </p>
        )}

      <DownloadMetadata download={download} />

      {download.error && (
        <p className="download-error">
          {download.error.code}: {download.error.message}
        </p>
      )}

      {download.status === 'completed' && download.destination && (
        <ConvertedFilesList
          conversions={conversions}
          source={download.destination}
          onOpen={onOpenConversion}
          onOpenLocation={onOpenFileLocation}
        />
      )}
      {download.status === 'completed' && download.destination && (
        <ConversionControl
          conversion={conversion}
          disabled={startingConversions.has(download.destination)}
          onStart={(options) => onStartConversion(download, options)}
          onCancel={(id) => onCancelConversion(id)}
        />
      )}
    </li>
  )
}

function sourceLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function latestConversionFor(
  conversions: Record<string, Conversion>,
  input: string | undefined
): Conversion | undefined {
  if (!input) {
    return undefined
  }
  return Object.values(conversions)
    .filter((conversion) => conversion.input === input)
    .sort((a, b) => b.createdAt - a.createdAt)[0]
}

function DownloadThumbnail({ download }: { download: Download }) {
  const { t } = useTranslation()
  if (download.status !== 'completed') {
    return null
  }
  return <MediaThumbnail src={download.thumbnail} alt={download.title ?? t('downloads.videoThumbnail')} />
}

function ConvertedFilesList({
  conversions,
  source,
  onOpen,
  onOpenLocation
}: {
  conversions: Record<string, Conversion>
  source: string
  onOpen: (path: string) => void
  onOpenLocation: (path: string) => void
}) {
  const { t, locale } = useLocale()
  const seenOutputs = new Set<string>()
  const items = Object.values(conversions)
    .filter((conversion) => conversion.status === 'completed' && conversion.input === source)
    .sort((a, b) => b.createdAt - a.createdAt)
    .filter((conversion) => {
      if (seenOutputs.has(conversion.output)) {
        return false
      }
      seenOutputs.add(conversion.output)
      return true
    })
  if (items.length === 0) {
    return null
  }
  return (
    <div className="converted-list">
      <span className="converted-list-label">{t('downloads.convertedFiles')}</span>
      {items.map((item) => {
        const kind = item.type === 'extractAudio' ? t('downloads.kindAudio') : t('downloads.kindVideo')
        const fallbackTitle =
          item.type === 'extractAudio'
            ? t('downloads.convertedAudio')
            : t('downloads.convertedVideo')
        const created = formatDate(item.createdAt, locale)
        return (
          <div key={item.id} className="converted-item">
            <MediaThumbnail
              src={item.thumbnail}
              alt={t('downloads.convertedThumbnail', { kind })}
            />
            <div className="converted-main">
              <span className="download-title" title={item.title ?? fallbackTitle}>
                <bdi dir="auto">{item.title ?? fallbackTitle}</bdi>
              </span>
              <span className="converted-metadata">
                <span>{kind}</span>
                {formatDuration(item.duration) && <span>{formatDuration(item.duration)}</span>}
                {outputFormat(item.output) && <span>{outputFormat(item.output)}</span>}
                {item.fileSize != null && <span>{formatBytes(item.fileSize)}</span>}
                {created && <span>{created}</span>}
              </span>
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => onOpen(item.output)}>
              {t('downloads.openConvertedFile')}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => onOpenLocation(item.output)}>
              {t('common.openFileLocation')}
            </button>
          </div>
        )
      })}
    </div>
  )
}

function outputFormat(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  const fileName = normalized.slice(normalized.lastIndexOf('/') + 1)
  const dot = fileName.lastIndexOf('.')
  if (dot === -1) {
    return ''
  }
  return fileName.slice(dot + 1).toUpperCase()
}

function DownloadMetadata({ download }: { download: Download }) {
  const { t, locale } = useLocale()
  if (download.status !== 'completed') {
    return null
  }
  const items: Array<{ key: string; label: string; value: string; location?: boolean }> = []
  if (download.duration !== undefined) {
    const duration = formatDuration(download.duration)
    if (duration) {
      items.push({ key: 'duration', label: t('downloads.metaDuration'), value: duration })
    }
  }
  if (download.resolution) {
    items.push({ key: 'resolution', label: t('downloads.metaResolution'), value: download.resolution })
  }
  if (download.extension) {
    items.push({ key: 'format', label: t('downloads.metaFormat'), value: download.extension.toUpperCase() })
  }
  if (download.videoCodec) {
    items.push({
      key: 'video-codec',
      label: t('downloads.metaVideoCodec'),
      value: download.videoCodec
    })
  }
  if (download.audioCodec) {
    items.push({
      key: 'audio-codec',
      label: t('downloads.metaAudioCodec'),
      value: download.audioCodec
    })
  }
  if (download.fps != null) {
    items.push({ key: 'fps', label: t('downloads.metaFps'), value: String(download.fps) })
  }
  if (download.destination) {
    items.push({
      key: 'location',
      label: t('downloads.metaLocation'),
      value: download.destination,
      location: true
    })
  } else if (download.directory) {
    items.push({
      key: 'location',
      label: t('downloads.metaLocation'),
      value: download.directory,
      location: true
    })
  }
  const downloaded = formatDate(download.createdAt, locale)
  if (downloaded) {
    items.push({ key: 'downloaded', label: t('downloads.metaDownloaded'), value: downloaded })
  }
  if (items.length === 0) {
    return null
  }
  return (
    <dl className="download-metadata">
      {items.map((item) => (
        <div key={item.key} className="download-metadata-item">
          <dt>{item.label}</dt>
          <dd
            className={item.location ? 'download-location' : undefined}
            title={item.location ? item.value : undefined}
          >
            {item.location ? <bdi dir="auto">{item.value}</bdi> : item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function DownloadProgressBar({ download }: { download: Download }) {
  const { t } = useTranslation()
  const { percent, downloadedBytes, totalBytes, speedBytesPerSecond, etaSeconds } =
    download.progress
  const progressText: string[] = []
  if (downloadedBytes !== undefined && totalBytes !== undefined) {
    progressText.push(`${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`)
  }
  if (speedBytesPerSecond !== undefined) {
    progressText.push(`${formatBytes(speedBytesPerSecond)}/s`)
  }
  if (etaSeconds !== undefined) {
    progressText.push(t('progress.eta', { time: formatDuration(etaSeconds) }))
  }

  const isActive = ['queued', 'inspecting', 'downloading', 'processing', 'paused'].includes(
    download.status
  )
  const effectivePercent =
    percent ?? (download.playlistId !== undefined && isActive ? 0 : undefined)
  if (effectivePercent === undefined && progressText.length === 0 && !isActive) {
    return null
  }

  const label = [
    effectivePercent !== undefined &&
    !(download.status === 'completed' && effectivePercent === 100 && progressText.length === 0)
      ? `${Math.round(effectivePercent)}%`
      : '',
    download.retryCount ? t('common.retryCount', { count: download.retryCount }) : '',
    progressText.join(' · ')
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="download-progress" data-state={download.status}>
      <ProgressBar
        percent={effectivePercent}
        status={download.status}
        ariaLabel={t('progress.download', { title: download.title ?? download.url })}
        valueText={label || undefined}
      />
      {label && <span className="progress-label">{label}</span>}
    </div>
  )
}

function canCancel(download: Download): boolean {
  return ['queued', 'inspecting', 'downloading', 'processing', 'paused'].includes(download.status)
}

function canPause(download: Download): boolean {
  return download.status === 'downloading' || download.status === 'processing'
}

function canRetry(download: Download): boolean {
  return download.status === 'failed' || download.status === 'cancelled'
}

function canDelete(download: Download): boolean {
  return TERMINAL_STATUSES.includes(download.status)
}
