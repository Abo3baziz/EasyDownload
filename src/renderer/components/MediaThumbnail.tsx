import { useEffect, useState } from 'react'
import { useTranslation } from '../state/preferencesState'

export interface MediaThumbnailProps {
  src?: string
  alt: string
  imgClassName?: string
  fallbackClassName?: string
  /** Changes when the surrounding record is refreshed, even if the URL is the same. */
  retryToken?: string | number
}

export function MediaThumbnail({
  src,
  alt,
  imgClassName = 'download-thumbnail',
  fallbackClassName = 'download-thumbnail-fallback',
  retryToken
}: MediaThumbnailProps) {
  const { t } = useTranslation()
  const [failedSrc, setFailedSrc] = useState<string>()

  useEffect(() => {
    setFailedSrc(undefined)
  }, [src, retryToken])

  if (!src || failedSrc === src) {
    return (
      <div className={fallbackClassName} aria-hidden="true">
        {t('downloads.mediaFallback')}
      </div>
    )
  }
  return <img className={imgClassName} src={src} alt={alt} onError={() => setFailedSrc(src)} />
}
