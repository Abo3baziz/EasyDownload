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
  conversions: Pick<ConversionManager, 'removeForInput'>
): Promise<boolean> {
  const download = await downloads.get(id)
  const removed = await downloads.remove(id)
  if (!removed) {
    return false
  }
  if (download.status === 'completed' && download.destination) {
    await conversions.removeForInput(download.destination)
  }
  return true
}
