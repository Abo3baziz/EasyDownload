import { useDownloadMeta, useDownloadsData } from '../state/downloadState'

const ACTIVE_STATUSES = ['downloading', 'processing', 'inspecting'] as const

export function ConsoleStatusBar() {
  const { downloads } = useDownloadsData()
  const { counts } = useDownloadMeta()
  const active = downloads.find(
    (download) => (ACTIVE_STATUSES as readonly string[]).includes(download.status)
  )
  const percent = Math.round(active?.progress.percent ?? 0)

  return (
    <footer className="console-bar" aria-label="Console status">
      <div className="console-bar-state">
        <span className={active ? 'console-led live' : 'console-led'} aria-hidden="true" />
        <span className={active ? 'console-bar-mode live' : 'console-bar-mode'}>
          {active ? 'On air' : 'Standby'}
        </span>
      </div>
      <div className="console-bar-track">
        {active ? (
          <>
            <span className="console-bar-title" title={active.title ?? active.url}>
              {active.title ?? active.url}
            </span>
            <span className="console-bar-progress">{percent}%</span>
          </>
        ) : (
          <span className="console-bar-idle">No active transfer</span>
        )}
      </div>
      <div
        className={active ? 'console-bar-meters live' : 'console-bar-meters'}
        aria-hidden="true"
      >
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index} style={{ animationDelay: `${index * 90}ms` }} />
        ))}
      </div>
      <div className="console-bar-counts">
        <span>
          <b>{counts.queue}</b> queue
        </span>
        <span>
          <b>{counts.completed}</b> done
        </span>
        <span>
          <b>{counts.failed}</b> failed
        </span>
      </div>
    </footer>
  )
}
