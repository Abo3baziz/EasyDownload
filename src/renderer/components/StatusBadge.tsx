import type { DownloadStatus } from '../../shared/types/download'
import { CheckIcon, CloseIcon } from './icons'

const STATUS_LABELS: Record<DownloadStatus, string> = {
  queued: 'Queued',
  inspecting: 'Inspecting',
  downloading: 'Downloading',
  processing: 'Processing',
  paused: 'Paused',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled'
}

export function StatusBadge({ status }: { status: DownloadStatus }) {
  return (
    <span
      className={`status-badge status-${status}`}
      data-status={status}
      aria-live="polite"
    >
      {status === 'completed' ? (
        <CheckIcon className="status-badge-icon" />
      ) : status === 'failed' ? (
        <CloseIcon className="status-badge-icon" />
      ) : (
        <span className="status-badge-dot" aria-hidden="true" />
      )}
      {STATUS_LABELS[status] ?? status}
    </span>
  )
}
