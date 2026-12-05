import type { Download } from '../../shared/types/download'
import type { TranslationKey } from '../../shared/i18n'
import { useDownloadsData } from '../state/downloadState'
import { useTranslation } from '../state/preferencesState'
import { ProgressBar } from './ProgressBar'
import { ChevronRightIcon } from './icons'

const ACTIVE_STATUSES = new Set(['queued', 'inspecting', 'downloading', 'processing', 'paused'])
const STATUS_LABELS: Record<string, TranslationKey> = {
  queued: 'status.queued',
  inspecting: 'status.inspecting',
  downloading: 'status.downloading',
  processing: 'status.processing',
  paused: 'status.paused'
}

export function NowPanel({
  onOpenQueue,
  onOpenHome
}: {
  onOpenQueue: () => void
  onOpenHome: () => void
}) {
  const { t } = useTranslation()
  const { downloads } = useDownloadsData()
  const active = downloads.filter((download) => ACTIVE_STATUSES.has(download.status))
  const visible = active.slice(0, 4)

  return (
    <aside className="now-panel" aria-label={t('now.activeDownloads')}>
      <div className="now-panel-header">
        <h2>{t('now.title')}</h2>
        {active.length > 0 && <span className="now-panel-count">{active.length}</span>}
      </div>

      {active.length === 0 ? (
        <div className="now-panel-empty">
          <p>{t('now.empty')}</p>
          <button type="button" className="btn btn-quiet" onClick={onOpenHome}>
            {t('now.addDownload')}
          </button>
        </div>
      ) : (
        <ul className="now-list">
          {visible.map((download) => (
            <NowItem key={download.id} download={download} />
          ))}
        </ul>
      )}

      {active.length > 0 && (
        <button type="button" className="now-panel-link" onClick={onOpenQueue}>
          {t('now.openQueue')}
          <ChevronRightIcon className="icon-directional" />
        </button>
      )}
    </aside>
  )
}

function NowItem({ download }: { download: Download }) {
  const { t } = useTranslation()
  const title = download.title ?? download.url
  return (
    <li className="now-item">
      <div className="now-item-heading">
        <span className="now-item-title" title={title}>
          <bdi dir="auto">{title}</bdi>
        </span>
        <span className="now-item-status">
          {STATUS_LABELS[download.status] ? t(STATUS_LABELS[download.status]!) : download.status}
        </span>
      </div>
      <ProgressBar
        percent={download.progress.percent}
        status={download.status}
        ariaLabel={t('progress.download', { title })}
        valueText={
          download.progress.percent !== undefined
            ? `${Math.round(download.progress.percent)}%`
            : t('now.waiting')
        }
        size="sm"
      />
      <span className="now-item-percent">
        {download.progress.percent !== undefined
          ? `${Math.round(download.progress.percent)}%`
          : t('now.waiting')}
      </span>
    </li>
  )
}
