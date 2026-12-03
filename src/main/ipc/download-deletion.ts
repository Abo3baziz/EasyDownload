import { AppError } from '../utils/errors'
import type { ConversionManager } from '../services/conversion/conversion-manager'
import type { DownloadManager } from '../services/download/download-manager'

/**
 * Removes a download record first and only then its linked conversion metadata.
 * If the download removal fails, nothing else is touched. If conversion cleanup
 * fails after the record is gone, the record stays deleted (the stale metadata
 * is harmless and can be cleaned later).
 */
export async function deleteDownloadWithLinkedConversions(
  id: string,
  downloads: Pick<DownloadManager, 'get' | 'remove'>,
  conversions: Pick<ConversionManager, 'hasActiveForInput' | 'removeForInput'>
): Promise<boolean> {
  const download = await downloads.get(id)
  const destination = download.destination
  if (download.status === 'completed' && destination) {
    if (await conversions.hasActiveForInput(destination)) {
      throw new AppError(
        'ProcessingError',
        'Cannot delete a download while a conversion is running.'
      )
    }
  }

  const removed = await downloads.remove(id)
  if (!removed) {
    return false
  }
  if (download.status === 'completed' && destination) {
    try {
      await conversions.removeForInput(destination)
    } catch (err) {
      // The download is already gone; a stale metadata record is harmless and
      // must not turn a successful deletion into a reported failure.
      console.error('[downloadDeletion] Failed to remove linked conversion metadata.', err)
    }
  }
  return true
}
