import { describe, expect, it, vi } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import { buildApplicationMenuTemplate } from './menu'

function menu(
  template: MenuItemConstructorOptions[],
  label: string
): MenuItemConstructorOptions[] {
  const entry = template.find((item) => item.label === label)
  if (!entry || !Array.isArray(entry.submenu)) {
    throw new Error(`Menu "${label}" was not found.`)
  }
  return entry.submenu
}

function click(item: MenuItemConstructorOptions | undefined): void {
  item?.click?.(undefined as never, undefined, undefined as never)
}

function setup(language: 'en' | 'ar', isMac = false) {
  const sendCommand = vi.fn()
  const showAbout = vi.fn()
  const template = buildApplicationMenuTemplate({
    language,
    isMac,
    appVersion: '1.5.0',
    sendCommand,
    showAbout
  })
  return { template, sendCommand, showAbout }
}

describe('buildApplicationMenuTemplate', () => {
  it('builds the English menu and keeps the existing commands', () => {
    const { template, sendCommand } = setup('en')

    expect(template.some((item) => item.label === 'File')).toBe(true)
    const view = menu(template, 'View')
    expect(view.map((item) => item.label).filter(Boolean)).toEqual(
      expect.arrayContaining([
        'Home',
        'Downloads',
        'Queue',
        'Completed',
        'Cancelled',
        'Failed',
        'History',
        'Settings',
        'Toggle Sidebar'
      ])
    )

    const newDownload = menu(template, 'File').find((item) => item.label === 'New Download')
    expect(newDownload?.accelerator).toBe('CmdOrCtrl+N')
    click(newDownload)
    expect(sendCommand).toHaveBeenCalledWith('new-download')

    click(view.find((item) => item.label === 'Settings'))
    expect(sendCommand).toHaveBeenCalledWith('settings')

    click(view.find((item) => item.label === 'Toggle Sidebar'))
    expect(sendCommand).toHaveBeenCalledWith('toggle-sidebar')
  })

  it('translates the menu and the About dialog into Arabic', () => {
    const { template, showAbout } = setup('ar')

    expect(template.map((item) => item.label).filter(Boolean)).toEqual([
      'ملف',
      'تعديل',
      'عرض',
      'نافذة',
      'مساعدة'
    ])
    const view = menu(template, 'عرض')
    expect(view.some((item) => item.label === 'الرئيسية')).toBe(true)
    expect(view.some((item) => item.label === 'التنزيلات')).toBe(true)
    expect(view.some((item) => item.label === 'الإعدادات')).toBe(true)

    const about = menu(template, 'مساعدة').find((item) => item.label === 'حول EasyDownload')
    click(about)
    expect(showAbout).toHaveBeenCalledWith({
      title: 'حول EasyDownload',
      detail:
        'الإصدار 1.5.0\nأداة تنزيل وسائط محلية أولًا لـ YouTube وغيرها من المواقع المدعومة.'
    })
  })

  it('uses platform-specific window items', () => {
    const macTemplate = setup('en', true).template
    const macWindow = menu(macTemplate, 'Window')
    expect(macWindow.some((item) => item.label === 'Zoom')).toBe(true)
    expect(macWindow.some((item) => item.label === 'Bring All to Front')).toBe(true)

    const { template } = setup('en')
    const windowMenu = menu(template, 'Window')
    expect(windowMenu.some((item) => item.role === 'close')).toBe(true)
    expect(windowMenu.some((item) => item.role === 'front')).toBe(false)
  })
})
