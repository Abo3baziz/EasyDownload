import type { Download } from '../../shared/types/download'
import { useDownloadsData } from '../state/downloadState'
import { ProgressBar } from './ProgressBar'
import { ChevronRightIcon } from './icons'

const ACTIVE_STATUSES = new Set(['queued', 'inspecting', 'downloading', 'processing', 'paused'])
const STATUS_LABELS: Record<string, string> = {
  queued: 'Queued',
  inspecting: 'Inspecting',
  downloading: 'Downloading',
  processing: 'Processing',
  paused: 'Paused'
}

export function NowPanel({
  onOpenQueue,
  onOpenHome
}: {
  onOpenQueue: () => void
  onOpenHome: () => void
}) {
  const { downloads } = useDownloadsData()
  const active = downloads.filter((download) => ACTIVE_STATUSES.has(download.status))
  const visible = active.slice(0, 4)

  return (
    <aside className="now-panel" aria-label="Active downloads">
      <div className="now-panel-header">
        <h2>Now</h2>
        {active.length > 0 && <span className="now-panel-count">{active.length}</span>}
      </div>

      {active.length === 0 ? (
        <div className="now-panel-empty">
          <p>Nothing is downloading.</p>
          <button type="button" className="btn btn-quiet" onClick={onOpenHome}>
            Add a download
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
          Open queue
          <ChevronRightIcon className="icon-directional" />
        </button>
      )}
    </aside>
  )
}

function NowItem({ download }: { download: Download }) {
  const title = download.title ?? download.url
  return (
    <li className="now-item">
      <div className="now-item-heading">
        <span className="now-item-title" title={title}>
          <bdi dir="auto">{title}</bdi>
        </span>
        <span className="now-item-status">{STATUS_LABELS[download.status] ?? download.status}</span>
      </div>
      <ProgressBar
        percent={download.progress.percent}
        status={download.status}
        ariaLabel={`${title} download progress`}
        valueText={
          download.progress.percent !== undefined
            ? `${Math.round(download.progress.percent)}%`
            : 'Waiting'
        }
        size="sm"
      />
      <span className="now-item-percent">
        {download.progress.percent !== undefined
          ? `${Math.round(download.progress.percent)}%`
          : 'Waiting'}
      </span>
    </li>
  )
}
