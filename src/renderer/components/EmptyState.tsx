import { DownloadIcon } from './icons'

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon" aria-hidden="true">
        <DownloadIcon />
      </span>
      <p className="empty-state-message">{message}</p>
    </div>
  )
}
