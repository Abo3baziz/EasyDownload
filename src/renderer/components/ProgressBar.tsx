import type { DownloadStatus } from '../../shared/types/download'
import { useTranslation } from '../state/preferencesState'

interface ProgressBarProps {
  percent?: number
  status: DownloadStatus
  ariaLabel: string
  valueText?: string
  size?: 'sm' | 'md'
}

const INDETERMINATE_STATUSES: ReadonlySet<DownloadStatus> = new Set([
  'inspecting',
  'processing',
  'downloading'
])

/**
 * Shared progress indicator. The fill is moved with `transform: scaleX()` so
 * updates stay on the compositor and interpolate from the current value rather
 * than restarting an animation. Unknown progress uses a quiet indeterminate
 * state only while the download is actually active.
 */
export function ProgressBar({
  percent,
  status,
  ariaLabel,
  valueText,
  size = 'md'
}: ProgressBarProps) {
  const { t } = useTranslation()
  const hasPercent = percent !== undefined && Number.isFinite(percent)
  const clamped = hasPercent ? Math.min(100, Math.max(0, percent)) : 0
  const indeterminate = !hasPercent && INDETERMINATE_STATUSES.has(status)

  return (
    <div
      className={`progress-track progress-track-${size}${
        indeterminate ? ' progress-indeterminate' : ''
      }`}
      data-state={status}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={hasPercent ? Math.round(clamped) : undefined}
      aria-valuetext={
        hasPercent ? valueText : indeterminate ? t('progress.unavailable') : undefined
      }
    >
      <div
        className="progress-fill"
        style={hasPercent ? { transform: `scaleX(${clamped / 100})` } : undefined}
      />
    </div>
  )
}
