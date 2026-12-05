import { BrowserWindow, ipcMain, nativeTheme } from 'electron'
import { IPC_CHANNELS } from '../../shared/constants/ipc'
import {
  conversionStartSchema,
  downloadOptionsSchema,
  idSchema,
  inspectUrlSchema,
  pathSchema,
  playlistDownloadSchema,
  settingsPreferencesSchema
} from '../../shared/schemas'
import type { InspectionResult } from '../../shared/types/media'
import type { AppSettings } from '../../shared/types/settings'
import { createAndStartDownload } from '../services/download/create-and-start'
import type { Services } from '../services'
import { deleteDownloadWithLinkedConversions } from './download-deletion'
import { registerIpcHandler } from './handle'
import { createPathGuard } from './path-guard'
import { createBroadcastThrottle } from './broadcast-throttle'
import { createConversionBroadcastThrottle } from './conversion-broadcast-throttle'

export interface IpcOptions {
  onSettingsChanged?: (settings: AppSettings) => void
}

export function registerIpc(services: Services, options: IpcOptions = {}): void {
  const pathGuard = createPathGuard({
    getDownloadDirectory: async () => (await services.settings.load()).downloadDirectory,
    getAllowedRoots: async () => [
      ...(await services.downloads.getKnownDirectories()),
      ...(await services.conversions.getKnownDirectories())
    ]
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.mediaInspect, inspectUrlSchema, async ({ url }) => {
    const result = await services.media.inspectUrl(url)
    await services.inspectionHistory.add({
      url,
      thumbnail: thumbnailOf(result)
    })
    return result
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadCreate, downloadOptionsSchema, async (options) => {
    const directory = await pathGuard.assertWithinDownloadDirectory(options.directory)
    return services.downloads.create({ ...options, directory })
  })
  registerIpcHandler(
    ipcMain,
    IPC_CHANNELS.downloadCreateAndStart,
    downloadOptionsSchema,
    async (options) => {
      await pathGuard.assertWithinDownloadDirectory(options.directory)
      return createAndStartDownload(services.downloads, options)
    }
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.playlistDownload, playlistDownloadSchema, async (options) => {
    const directory = await pathGuard.assertWithinDownloadDirectory(options.directory)
    return services.downloads.downloadPlaylist({ ...options, directory })
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.playlistCancel, idSchema, ({ id }) =>
    services.downloads.cancelPlaylist(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadStart, idSchema, ({ id }) =>
    services.downloads.start(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadPause, idSchema, ({ id }) =>
    services.downloads.pause(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadResume, idSchema, ({ id }) =>
    services.downloads.resume(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadCancel, idSchema, ({ id }) =>
    services.downloads.cancel(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadDelete, idSchema, ({ id }) =>
    deleteDownloadWithLinkedConversions(id, services.downloads, services.conversions)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadRetry, idSchema, ({ id }) =>
    services.downloads.retry(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadGet, idSchema, ({ id }) =>
    services.downloads.get(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadList, undefined, () =>
    services.downloads.list()
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.downloadClearQueue, undefined, () =>
    services.downloads.clearQueue()
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.historyClear, undefined, async () => {
    const downloads = await services.downloads.clearHistory()
    await services.conversions.clearHistory()
    return downloads
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.settingsSelectDownloadDirectory, undefined, async () => {
    const selected = await services.files.selectDirectory()
    if (!selected) {
      return null
    }
    const directory = await services.files.resolveDirectory(selected)
    return services.settings.setDownloadDirectory(directory)
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.fileOpen, pathSchema, async ({ path }) => {
    const safePath = await pathGuard.assertAllowedPath(path)
    return services.files.openFile(safePath)
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.fileOpenDirectory, pathSchema, async ({ path }) => {
    const safePath = await pathGuard.assertAllowedPath(path)
    return services.files.openDirectory(safePath)
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.fileOpenLocation, pathSchema, async ({ path }) => {
    const safePath = await pathGuard.assertAllowedPath(path)
    return services.files.openFileLocation(safePath)
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.settingsGet, undefined, async () => {
    const settings = await services.settings.load()
    nativeTheme.themeSource = settings.theme
    return settings
  })
  registerIpcHandler(
    ipcMain,
    IPC_CHANNELS.settingsUpdate,
    settingsPreferencesSchema,
    async (preferences) => {
      const settings = await services.settings.updatePreferences(preferences)
      nativeTheme.themeSource = settings.theme
      options.onSettingsChanged?.(settings)
      return settings
    }
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.dependenciesGet, undefined, () =>
    services.dependencies.checkAll()
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.conversionStart, conversionStartSchema, async (options) => {
    const input = await pathGuard.assertAllowedPath(options.input)
    return services.conversions.start({ ...options, input })
  })
  registerIpcHandler(ipcMain, IPC_CHANNELS.conversionCancel, idSchema, ({ id }) =>
    services.conversions.cancel(id)
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.conversionList, undefined, () =>
    services.conversions.list()
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.inspectionHistoryList, undefined, () =>
    services.inspectionHistory.list()
  )
  registerIpcHandler(ipcMain, IPC_CHANNELS.inspectionHistoryDelete, idSchema, ({ id }) =>
    services.inspectionHistory.remove(id)
  )

  const progressThrottle = createBroadcastThrottle(200)
  services.downloads.onUpdate((download) => {
    if (!progressThrottle.shouldSend(download)) {
      return
    }
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(IPC_CHANNELS.downloadStateEvent, download)
    }
    void services.notifications.notify(download)
  })

  services.downloads.onDelete((download) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(IPC_CHANNELS.downloadDeletedEvent, download)
    }
  })

  const conversionThrottle = createConversionBroadcastThrottle(200)
  services.conversions.onUpdate((conversion) => {
    if (!conversionThrottle.shouldSend(conversion)) {
      return
    }
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(IPC_CHANNELS.conversionStateEvent, conversion)
    }
  })

  services.inspectionHistory.onUpdate((entry) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(IPC_CHANNELS.inspectionHistoryStateEvent, entry)
    }
  })

  services.inspectionHistory.onDelete((entry) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(IPC_CHANNELS.inspectionHistoryDeleteEvent, entry)
    }
  })
}

function thumbnailOf(result: InspectionResult): string | undefined {
  return result.kind === 'playlist' ? result.playlist.thumbnail : result.media.thumbnail
}
