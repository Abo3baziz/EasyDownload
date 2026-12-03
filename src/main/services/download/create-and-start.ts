import type { Download, DownloadOptions } from '../../../shared/types/download'
import type { DownloadManager } from './download-manager'

type Manager = Pick<DownloadManager, 'create' | 'start' | 'cancel' | 'remove'>

/**
 * Creates and starts a download as one operation. If starting fails, the
 * freshly created record is cancelled and removed so no unusable queued job is
 * left behind.
 */
export async function createAndStartDownload(
  manager: Manager,
  options: DownloadOptions
): Promise<Download> {
  const created = await manager.create(options)
  try {
    return await manager.start(created.id)
  } catch (error) {
    await manager.cancel(created.id).catch(() => undefined)
    await manager.remove(created.id).catch(() => undefined)
    throw error
  }
}
