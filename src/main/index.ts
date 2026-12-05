import { app, BrowserWindow, dialog, Menu, nativeTheme, session, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { registerIpc } from './ipc'
import type { Services } from './services'
import { createServices } from './services'
import { buildApplicationMenuTemplate } from './menu'
import { isAllowedRendererNavigation } from './utils/navigation'
import { IPC_CHANNELS } from '../shared/constants/ipc'
import { resolveLanguage } from '../shared/i18n'
import type { Language } from '../shared/i18n'

let activeServices: Services | undefined
let mainWindow: BrowserWindow | undefined
let menuLanguage: Language | undefined
let shutdownComplete = false

function resolveWindowIcon(): string | undefined {
  const icon = join(app.getAppPath(), 'build', 'icons', '1024x1024.png')
  return existsSync(icon) ? icon : undefined
}

function focusMainWindow(): void {
  if (!mainWindow) {
    return
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }
  mainWindow.show()
  mainWindow.focus()
}

function createMainWindow(): BrowserWindow {
  const rendererDirectory = join(__dirname, '../renderer')
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  const window = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    show: false,
    title: 'EasyDownload',
    icon: resolveWindowIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  mainWindow = window

  window.on('ready-to-show', () => {
    window.show()
  })
  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = undefined
    }
  })

  const guardNavigation = (event: Electron.Event, url: string): void => {
    if (isAllowedRendererNavigation(url, { devServerUrl, rendererDirectory })) {
      return
    }
    event.preventDefault()
    if (/^https?:/i.test(url)) {
      void shell.openExternal(url)
    }
  }
  window.webContents.on('will-navigate', guardNavigation)
  window.webContents.on('will-redirect', guardNavigation)
  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  if (devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(join(rendererDirectory, 'index.html'))
  }

  return window
}

function setupServices(): void {
  activeServices = createServices({
    userDataDir: app.getPath('userData'),
    defaultDownloadDirectory: app.getPath('downloads'),
    selectDirectory: async () => {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled) {
        return null
      }
      return result.filePaths[0] ?? null
    },
    openPath: (path) => shell.openPath(path),
    showItemInFolder: (path) => shell.showItemInFolder(path),
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
    getSystemLanguages: () => app.getPreferredSystemLanguages()
  })
  registerIpc(activeServices, {
    onSettingsChanged: (settings) => {
      const language = resolveLanguage(settings.language, app.getPreferredSystemLanguages())
      if (language !== menuLanguage) {
        setupApplicationMenu(language)
      }
    }
  })
}

function sendMenuCommand(command: string): void {
  mainWindow?.webContents.send(IPC_CHANNELS.appMenuCommandEvent, command)
}

function setupApplicationMenu(language: Language): void {
  menuLanguage = language
  const template = buildApplicationMenuTemplate({
    language,
    isMac: process.platform === 'darwin',
    appVersion: app.getVersion(),
    sendCommand: sendMenuCommand,
    showAbout: ({ title, detail }) => {
      void dialog.showMessageBox({
        type: 'info',
        title,
        message: 'EasyDownload',
        detail
      })
    }
  })

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  console.log('[main] Another instance is already running; exiting this launch.')
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      focusMainWindow()
    } else if (app.isReady() && activeServices) {
      createMainWindow()
    }
  })

  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false)
    })
    session.defaultSession.setPermissionCheckHandler(() => false)

    setupServices()
    let language = resolveLanguage('system', app.getPreferredSystemLanguages())
    if (activeServices) {
      try {
        const settings = await activeServices.settings.load()
        nativeTheme.themeSource = settings.theme
        language = resolveLanguage(settings.language, app.getPreferredSystemLanguages())
      } catch (err) {
        console.error('[main] Failed to load the theme preference.', err)
      }
    }
    createMainWindow()
    setupApplicationMenu(language)

    app.on('activate', () => {
      if (!mainWindow) {
        createMainWindow()
      }
    })
  })
}

app.on('before-quit', (event) => {
  const services = activeServices
  if (!services || shutdownComplete) {
    return
  }
  event.preventDefault()
  void Promise.all([services.downloads.shutdown(), services.conversions.shutdown()])
    .catch(() => undefined)
    .finally(() => {
      shutdownComplete = true
      app.quit()
    })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
