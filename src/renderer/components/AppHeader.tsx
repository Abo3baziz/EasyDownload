import type { SidebarSection } from './Sidebar'
import { useDownloadMeta, useDownloadsData } from '../state/downloadState'
import { DownloadIcon } from './icons'

const SECTION_LABELS: Record<SidebarSection, string> = {
  home: 'Add download',
  downloads: 'Downloads',
  queue: 'Queue',
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Failed',
  history: 'History',
  settings: 'Settings'
}

const ACTIVE_STATUSES = new Set(['queued', 'inspecting', 'downloading', 'processing', 'paused'])

export function AppHeader({
  section,
  onOpenQueue
}: {
  section: SidebarSection
  onOpenQueue: () => void
}) {
  const { counts } = useDownloadMeta()
  const { downloads } = useDownloadsData()
  const active = downloads.filter((download) => ACTIVE_STATUSES.has(download.status))
  const withPercent = active.filter((download) => download.progress.percent !== undefined)
  const overall =
    withPercent.length > 0
      ? Math.round(
          withPercent.reduce((sum, download) => sum + (download.progress.percent ?? 0), 0) /
            withPercent.length
        )
      : undefined

  return (
    <header className="app-header">
      <div className="app-brand">
        <span className="app-mark" aria-hidden="true">
          <DownloadIcon />
        </span>
        <span className="app-name">EasyDownload</span>
        <span className="app-header-divider" aria-hidden="true" />
        <span className="app-section-name">{SECTION_LABELS[section]}</span>
      </div>

      {active.length > 0 ? (
        <button
          type="button"
          className="app-transfer-summary"
          onClick={onOpenQueue}
          aria-label="View active downloads"
          aria-live="polite"
        >
          <span className="transfer-dot" aria-hidden="true" />
          <span>
            {counts.queue} in queue
            {overall !== undefined ? ` · ${overall}%` : ''}
          </span>
        </button>
      ) : (
        <span className="app-transfer-idle">No active downloads</span>
      )}
    </header>
  )
}
