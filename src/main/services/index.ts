import { Notification } from 'electron'
import { existsSync } from 'node:fs'
import { access, readdir, stat, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Conversion } from '../../shared/types/conversion'
import type { AppSettings } from '../../shared/types/settings'
import { DEFAULT_PROXY_SETTINGS, DEFAULT_SETTINGS } from '../../shared/constants/defaults'
import { toProxyConfig } from '../../shared/utils/proxy'
import type { ConversionManager } from './conversion/conversion-manager'
import { createConversionManager } from './conversion/conversion-manager'
import type { DependencyManager } from './dependencies/dependency-manager'
import { createDependencyManager } from './dependencies/dependency-manager'
import type { DownloadManager } from './download/download-manager'
import { createDownloadManager } from './download/download-manager'
import { createDownloadTempLocations } from './download/download-temp'
import { resolveFfmpegBinary } from './ffmpeg/ffmpeg-resolver'
import type { FfmpegService } from './ffmpeg/ffmpeg-service'
import { createFfmpegService } from './ffmpeg/ffmpeg-service'
import type { FileManager } from './filesystem/file-manager'
import { createFileManager } from './filesystem/file-manager'
import type { HistoryManager } from './history/history-manager'
import { createHistoryManager } from './history/history-manager'
import type { InspectionHistoryManager } from './history/inspection-history-manager'
import { createInspectionHistoryManager } from './history/inspection-history-manager'
import { createJsonStore } from './history/json-store'
import type { MediaService } from './media/media-service'
import { createMediaService } from './media/media-service'
import type { NotificationManager } from './notifications/notification-manager'
import { createNotificationManager } from './notifications/notification-manager'
import { ProcessManager } from './process/process-manager'
import type { SettingsManager } from './settings/settings-manager'
import { createSettingsManager } from './settings/settings-manager'
import type { YtDlpService } from './ytdlp/ytdlp-service'
import { createYtDlpService } from './ytdlp/ytdlp-service'
import { resolveYtDlpBinary } from './ytdlp/yt-dlp-resolver'

export interface Services {
  media: MediaService
  downloads: DownloadManager
  files: FileManager
  dependencies: DependencyManager
  settings: SettingsManager
  history: HistoryManager
  inspectionHistory: InspectionHistoryManager
  notifications: NotificationManager
  ffmpeg: FfmpegService
  conversions: ConversionManager
}

export interface ServicesDeps {
  userDataDir: string
  defaultDownloadDirectory: string
  selectDirectory: () => Promise<string | null>
  openPath: (path: string) => Promise<string>
  showItemInFolder: (path: string) => void
  isPackaged: boolean
  resourcesPath: string
  appPath: string
  getSystemLanguages: () => readonly string[]
}

export function createServices(deps: ServicesDeps): Services {
  const processes = new ProcessManager()
  const statFile = async (
    path: string
  ): Promise<{ size: number; isFile: boolean } | undefined> => {
    try {
      const info = await stat(path)
      return { size: info.size, isFile: info.isFile() }
    } catch {
      return undefined
    }
  }
  const ytDlpCommand =
    resolveYtDlpBinary({
      isPackaged: deps.isPackaged,
      resourcesPath: deps.resourcesPath,
      appPath: deps.appPath
    }) ?? 'yt-dlp'
  const ffmpegBinary = resolveFfmpegBinary({
    isPackaged: deps.isPackaged,
    resourcesPath: deps.resourcesPath,
    appPath: deps.appPath
  })
  const ffmpegCommand = ffmpegBinary ?? 'ffmpeg'
  const ffmpegLocation = ffmpegBinary ? dirname(ffmpegBinary) : undefined
  const dependencies = createDependencyManager(processes, { ytDlpCommand, ffmpegCommand })
  const files = createFileManager({
    selectDirectory: deps.selectDirectory,
    openPath: deps.openPath,
    showItemInFolder: deps.showItemInFolder
  })
  const settingsDefaults: AppSettings = {
    downloadDirectory: deps.defaultDownloadDirectory,
    notificationsEnabled: DEFAULT_SETTINGS.notificationsEnabled,
    concurrencyLimit: DEFAULT_SETTINGS.concurrencyLimit,
    theme: DEFAULT_SETTINGS.theme,
    language: DEFAULT_SETTINGS.language,
    direction: DEFAULT_SETTINGS.direction,
    proxy: { ...DEFAULT_PROXY_SETTINGS }
  }
  const settings = createSettingsManager({
    dir: deps.userDataDir,
    defaults: settingsDefaults,
    resolveDirectory: files.resolveDirectory
  })
  const getProxy = async () => toProxyConfig((await settings.load()).proxy)
  const history = createHistoryManager({ dir: deps.userDataDir })
  const inspectionHistory = createInspectionHistoryManager({
    history: createJsonStore({
      dir: deps.userDataDir,
      fileName: 'inspection-history.json'
    })
  })
  const conversionHistory = createJsonStore<Conversion>({
    dir: deps.userDataDir,
    fileName: 'conversions.json'
  })
  const notifications = createNotificationManager({
    isSupported: () => Notification.isSupported(),
    getSettings: () => settings.load(),
    getSystemLanguages: deps.getSystemLanguages,
    show: (title, body) => {
      new Notification({ title, body }).show()
    }
  })
  const ytDlp: YtDlpService = createYtDlpService({ processes, ytDlpCommand, ffmpegLocation })
  const ffmpeg: FfmpegService = createFfmpegService({ processes, ffmpegCommand })
  const conversions = createConversionManager({
    ffmpeg,
    history: conversionHistory,
    fileExists: existsSync,
    deleteFile: async (path) => {
      await unlink(path).catch(() => undefined)
    },
    statFile
  })
  const media = createMediaService({ dependencies, ytDlp, getProxy })
  const downloads = createDownloadManager({
    ytDlp,
    checkFfmpeg: () => dependencies.checkFfmpeg(),
    history,
    tempLocations: createDownloadTempLocations(join(deps.userDataDir, 'download-temp')),
    getProtectedHistoryInputs: async () => conversions.getLinkedInputs(),
    fileExists: existsSync,
    listDirectory: async (dir) => {
      try {
        return await readdir(dir)
      } catch {
        return []
      }
    },
    getConcurrencyLimit: async () => (await settings.load()).concurrencyLimit,
    getProxy,
    fileExistsAsync: async (path) => {
      try {
        await access(path)
        return true
      } catch {
        return false
      }
    },
    statFile
  })

  return {
    media,
    downloads,
    files,
    dependencies,
    settings,
    history,
    inspectionHistory,
    notifications,
    ffmpeg,
    conversions
  }
}
