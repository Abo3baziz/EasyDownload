import type { DownloadStatus } from '../../shared/types/download'
import type { TranslationKey } from '../../shared/i18n'
import { useTranslation } from '../state/preferencesState'
import { CheckIcon, CloseIcon } from './icons'

const STATUS_LABELS: Record<DownloadStatus, TranslationKey> = {
  queued: 'status.queued',
  inspecting: 'status.inspecting',
  downloading: 'status.downloading',
  processing: 'status.processing',
  paused: 'status.paused',
  completed: 'status.completed',
  failed: 'status.failed',
  cancelled: 'status.cancelled'
}

export function StatusBadge({ status }: { status: DownloadStatus }) {
  const { t } = useTranslation()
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
      {t(STATUS_LABELS[status])}
    </span>
  )
}
