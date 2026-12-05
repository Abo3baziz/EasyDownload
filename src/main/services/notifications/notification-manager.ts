import type { Download } from '../../../shared/types/download'
import type { AppSettings } from '../../../shared/types/settings'
import { resolveLanguage, translate } from '../../../shared/i18n'
import type { Language } from '../../../shared/i18n'

export interface NotificationManager {
  notify(download: Download): Promise<void>
}

export interface NotificationManagerOptions {
  isSupported: () => boolean
  getSettings: () => Promise<AppSettings>
  getSystemLanguages?: () => readonly string[]
  show: (title: string, body: string) => void
}

export function createNotificationManager(options: NotificationManagerOptions): NotificationManager {
  async function notify(download: Download): Promise<void> {
    if (!options.isSupported()) {
      return
    }
    try {
      const settings = await options.getSettings()
      if (!settings.notificationsEnabled) {
        return
      }
      const language = resolveLanguage(
        settings.language,
        options.getSystemLanguages?.() ?? []
      )
      const content = notificationContent(download, language)
      if (content) {
        options.show(content.title, content.body)
      }
    } catch {
      // Notification failures must never affect the download workflow.
    }
  }

  return { notify }
}

function notificationContent(
  download: Download,
  language: Language
): { title: string; body: string } | undefined {
  if (download.playlistId) {
    return undefined
  }
  const subject = download.title ?? download.fileName ?? download.url
  switch (download.status) {
    case 'completed':
      return { title: translate(language, 'notification.complete'), body: subject }
    case 'failed':
      return {
        title: translate(language, 'notification.failed'),
        body: download.error?.message ?? subject
      }
    default:
      return undefined
  }
}
