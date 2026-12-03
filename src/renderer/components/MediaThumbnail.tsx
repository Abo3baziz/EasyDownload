import { useEffect, useState } from 'react'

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
  const [failedSrc, setFailedSrc] = useState<string>()

  useEffect(() => {
    setFailedSrc(undefined)
  }, [src, retryToken])

  if (!src || failedSrc === src) {
    return (
      <div className={fallbackClassName} aria-hidden="true">
        No thumbnail
      </div>
    )
  }
  return <img className={imgClassName} src={src} alt={alt} onError={() => setFailedSrc(src)} />
}
