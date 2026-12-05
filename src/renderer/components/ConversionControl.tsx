import { useState } from 'react'
import type { Conversion, ConversionStartOptions } from '../../shared/types/conversion'
import { formatDuration } from '../../shared/utils/format'
import type { TranslationKey } from '../../shared/i18n'
import { useTranslation } from '../state/preferencesState'

const CONVERSION_OPTIONS: readonly {
  labelKey: TranslationKey
  options: Omit<ConversionStartOptions, 'input'>
}[] = [
  {
    labelKey: 'conversion.videoH264',
    options: { type: 'convert', videoCodec: 'h264', audioCodec: 'copy' }
  },
  {
    labelKey: 'conversion.audioMp3',
    options: { type: 'extractAudio', audioCodec: 'mp3' }
  },
  {
    labelKey: 'conversion.audioAac',
    options: { type: 'extractAudio', audioCodec: 'aac' }
  },
  {
    labelKey: 'conversion.audioOpus',
    options: { type: 'extractAudio', audioCodec: 'opus' }
  },
  {
    labelKey: 'conversion.audioFlac',
    options: { type: 'extractAudio', audioCodec: 'flac' }
  }
]

interface ConversionControlProps {
  conversion?: Conversion
  disabled?: boolean
  onStart: (options: Omit<ConversionStartOptions, 'input'>) => void
  onCancel: (id: string) => void
}

export function ConversionControl({ conversion, disabled, onStart, onCancel }: ConversionControlProps) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState(0)

  if (conversion?.status === 'queued') {
    return (
      <div className="conversion-control">
        <span className="progress-label">{t('conversion.queued')}</span>
        <button type="button" className="btn" onClick={() => onCancel(conversion.id)}>
          {t('common.cancel')}
        </button>
      </div>
    )
  }

  if (conversion?.status === 'running') {
    const processedSeconds = Math.round(conversion.progress.processedMs / 1000)
    return (
      <div className="conversion-control">
        <span className="progress-label">
          {t('conversion.running')}
          {processedSeconds > 0 ? ` · ${formatDuration(processedSeconds)}` : ''}
        </span>
        <button type="button" className="btn" onClick={() => onCancel(conversion.id)}>
          {t('common.cancel')}
        </button>
      </div>
    )
  }

  return (
    <div className="conversion-control">
      {conversion && (
        <div className="conversion-result">
          {conversion.status === 'failed' && (
            <span className="download-error">
              {conversion.error?.code}: {conversion.error?.message}
            </span>
          )}
          {conversion.status === 'cancelled' && (
            <span className="download-meta">{t('conversion.cancelled')}</span>
          )}
        </div>
      )}
      <div className="conversion-form">
        <select
          aria-label={t('conversion.format')}
          value={selected}
          onChange={(event) => setSelected(Number(event.target.value))}
        >
          {CONVERSION_OPTIONS.map((option, index) => (
            <option key={option.labelKey} value={index}>
              {t(option.labelKey)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn"
          disabled={disabled}
          onClick={() => onStart(CONVERSION_OPTIONS[selected]!.options)}
        >
          {disabled ? t('conversion.starting') : t('common.convert')}
        </button>
      </div>
    </div>
  )
}
