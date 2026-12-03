import { app, BrowserWindow, dialog, session, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { registerIpc } from './ipc'
import type { Services } from './services'
import { createServices } from './services'
import { isAllowedRendererNavigation } from './utils/navigation'

let activeServices: Services | undefined
let mainWindow: BrowserWindow | undefined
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
    appPath: app.getAppPath()
  })
  registerIpc(activeServices)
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

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false)
    })
    session.defaultSession.setPermissionCheckHandler(() => false)

    setupServices()
    createMainWindow()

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
