import type { MenuItemConstructorOptions } from 'electron'
import { translate } from '../shared/i18n'
import type { Language, TranslationKey, TranslationParams } from '../shared/i18n'

export interface AboutDialogContent {
  title: string
  detail: string
}

export interface ApplicationMenuOptions {
  language: Language
  isMac: boolean
  appVersion: string
  sendCommand: (command: string) => void
  showAbout: (content: AboutDialogContent) => void
}

/**
 * Builds the native application menu in the selected interface language. The
 * template is pure so it can be rebuilt whenever the language preference
 * changes and verified without starting Electron.
 */
export function buildApplicationMenuTemplate({
  language,
  isMac,
  appVersion,
  sendCommand,
  showAbout
}: ApplicationMenuOptions): MenuItemConstructorOptions[] {
  const t = (key: TranslationKey, params?: TranslationParams): string =>
    translate(language, key, params)
  const sectionItem = (
    label: string,
    command: string,
    accelerator?: string
  ): MenuItemConstructorOptions => ({
    label,
    accelerator,
    registerAccelerator: accelerator ? accelerator !== 'CmdOrCtrl+B' : undefined,
    click: () => sendCommand(command)
  })
  const roleItem = (
    role: MenuItemConstructorOptions['role'],
    label: string
  ): MenuItemConstructorOptions => ({ role, label })
  const aboutTitle = t('menu.about')

  return [
    ...(isMac ? ([{ role: 'appMenu' }] as MenuItemConstructorOptions[]) : []),
    {
      label: t('menu.file'),
      submenu: [
        sectionItem(t('menu.newDownload'), 'new-download', 'CmdOrCtrl+N'),
        { type: 'separator' },
        roleItem('quit', t('menu.quit'))
      ]
    },
    {
      label: t('menu.edit'),
      submenu: [
        roleItem('undo', t('menu.undo')),
        roleItem('redo', t('menu.redo')),
        { type: 'separator' },
        roleItem('cut', t('menu.cut')),
        roleItem('copy', t('menu.copy')),
        roleItem('paste', t('menu.paste')),
        roleItem('delete', t('menu.delete')),
        { type: 'separator' },
        roleItem('selectAll', t('menu.selectAll'))
      ]
    },
    {
      label: t('menu.view'),
      submenu: [
        sectionItem(t('nav.home'), 'home', 'CmdOrCtrl+1'),
        sectionItem(t('section.downloads'), 'downloads', 'CmdOrCtrl+2'),
        sectionItem(t('section.queue'), 'queue', 'CmdOrCtrl+3'),
        sectionItem(t('section.completed'), 'completed'),
        sectionItem(t('section.cancelled'), 'cancelled'),
        sectionItem(t('section.failed'), 'failed'),
        sectionItem(t('section.history'), 'history', 'CmdOrCtrl+4'),
        { type: 'separator' },
        sectionItem(t('section.settings'), 'settings', 'CmdOrCtrl+5'),
        {
          label: t('sidebar.toggle'),
          accelerator: 'CmdOrCtrl+B',
          registerAccelerator: false,
          click: () => sendCommand('toggle-sidebar')
        },
        { type: 'separator' },
        roleItem('reload', t('menu.reload')),
        roleItem('toggleDevTools', t('menu.toggleDevTools')),
        { type: 'separator' },
        roleItem('resetZoom', t('menu.resetZoom')),
        roleItem('zoomIn', t('menu.zoomIn')),
        roleItem('zoomOut', t('menu.zoomOut')),
        { type: 'separator' },
        roleItem('togglefullscreen', t('menu.toggleFullscreen'))
      ]
    },
    {
      label: t('menu.window'),
      submenu: [
        roleItem('minimize', t('menu.minimize')),
        ...(isMac
          ? [
              roleItem('zoom', t('menu.zoom')),
              { type: 'separator' } as MenuItemConstructorOptions,
              roleItem('front', t('menu.bringAllToFront'))
            ]
          : [roleItem('close', t('menu.close'))])
      ]
    },
    {
      label: t('menu.help'),
      submenu: [
        {
          label: aboutTitle,
          click: () =>
            showAbout({
              title: aboutTitle,
              detail: `${t('menu.version', { version: appVersion })}\n${t('menu.aboutDescription')}`
            })
        }
      ]
    }
  ]
}
