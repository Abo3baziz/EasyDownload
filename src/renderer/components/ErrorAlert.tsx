import type { AppError, ErrorCode } from '../../shared/types/errors'
import type { TranslationKey } from '../../shared/i18n'
import { useTranslation } from '../state/preferencesState'

const ERROR_HEADINGS: Record<ErrorCode, TranslationKey> = {
  ValidationError: 'error.ValidationError',
  UnsupportedMediaError: 'error.UnsupportedMediaError',
  DependencyError: 'error.DependencyError',
  ProcessError: 'error.ProcessError',
  NetworkError: 'error.NetworkError',
  FilesystemError: 'error.FilesystemError',
  DownloadError: 'error.DownloadError',
  ProcessingError: 'error.ProcessingError',
  CancellationError: 'error.CancellationError',
  NotImplementedError: 'error.NotImplementedError',
  UnknownError: 'error.UnknownError'
}

/**
 * Shows a localized error heading while keeping the backend message and details
 * as the technical diagnostic in their original language.
 */
export function ErrorAlert({ error }: { error: AppError }) {
  const { t } = useTranslation()
  const detail =
    typeof error.details === 'string' && error.details !== error.message
      ? error.details
      : undefined
  return (
    <div className="alert" role="alert">
      <span className="alert-mark" aria-hidden="true">
        !
      </span>
      <span className="alert-copy">
        <strong>{t(ERROR_HEADINGS[error.code])}</strong> {error.message}
        {detail && <span className="alert-detail"> — {detail}</span>}
      </span>
    </div>
  )
}
