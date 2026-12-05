// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppSettings } from '../../shared/types/settings'
import type { PreloadApi } from '../../shared/types/preload'
import { PreferencesProvider } from '../state/preferencesState'
import { SettingsPage, parseConcurrencyLimit } from './SettingsPage'

function createApiMock(): PreloadApi {
  return {
    inspectUrl: vi.fn(),
    startDownload: vi.fn(),
    pauseDownload: vi.fn(),
    resumeDownload: vi.fn(),
    cancelDownload: vi.fn(),
    deleteDownload: vi.fn(),
    retryDownload: vi.fn(),
    getDownload: vi.fn(),
    listDownloads: vi.fn(),
    clearHistory: vi.fn(),
    clearQueue: vi.fn(),
    selectDownloadDirectory: vi.fn(),
    openFile: vi.fn(),
    openDirectory: vi.fn(),
    openFileLocation: vi.fn(),
    getSettings: vi.fn().mockResolvedValue({ ok: true, data: defaultSettings() }),
    updateSettings: vi.fn(),
    getDependencies: vi.fn().mockResolvedValue({
      ok: true,
      data: [
        { name: 'yt-dlp', available: true, version: '2026.08.19' },
        { name: 'ffmpeg', available: true, version: '7.1' }
      ]
    }),
    startConversion: vi.fn(),
    cancelConversion: vi.fn(),
    downloadPlaylist: vi.fn(),
    cancelPlaylist: vi.fn(),
    listConversions: vi.fn(),
    onDownloadStateChange: vi.fn(() => () => undefined),
    onDownloadDeleted: vi.fn(() => () => undefined),
    onConversionStateChange: vi.fn(() => () => undefined),
    listInspectionHistory: vi.fn(),
    deleteInspectionHistoryEntry: vi.fn(),
    onInspectionHistoryChange: vi.fn(() => () => undefined),
    onInspectionHistoryDeleted: vi.fn(() => () => undefined)
  }
}

function defaultSettings(): AppSettings {
  return {
    downloadDirectory: 'C:\\Downloads',
    notificationsEnabled: true,
    concurrencyLimit: 2,
    theme: 'system',
    language: 'system',
    direction: 'system',
    proxy: {
      enabled: false,
      url: '',
      username: '',
      password: ''
    }
  }
}

describe('SettingsPage', () => {
  let api: PreloadApi

  beforeEach(() => {
    api = createApiMock()
    window.mediaDownloader = api
  })

  afterEach(() => {
    document.documentElement.lang = 'en'
    document.documentElement.dir = 'ltr'
  })

  it('renders the settings form after loading', async () => {
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })
  })

  it('renders dependency availability and versions', async () => {
    render(<SettingsPage />)

    expect(await screen.findByText('yt-dlp')).toBeInTheDocument()
    expect(screen.getByText('2026.08.19')).toBeInTheDocument()
    expect(screen.getByText('FFmpeg')).toBeInTheDocument()
    expect(screen.getByText('7.1')).toBeInTheDocument()
    expect(api.getDependencies).toHaveBeenCalledTimes(1)
  })

  it('shows missing dependencies without blocking settings', async () => {
    api.getDependencies = vi.fn().mockResolvedValue({
      ok: true,
      data: [{ name: 'ffmpeg', available: false }]
    })
    render(<SettingsPage />)

    expect(await screen.findByText('Not available')).toBeInTheDocument()
    expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
  })

  it('shows a loading status while the dependency check is pending', async () => {
    api.getDependencies = vi.fn(() => new Promise<never>(() => undefined))
    render(<SettingsPage />)

    expect(await screen.findByRole('status')).toHaveTextContent('Checking dependencies…')
    expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
  })

  it('shows an inline error when the dependency check fails', async () => {
    api.getDependencies = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'DependencyError', message: 'Dependency check failed.' }
    })
    render(<SettingsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Missing dependency')
    expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeInTheDocument()
  })

  it('shows an inline error when the dependency check rejects', async () => {
    api.getDependencies = vi.fn().mockRejectedValue(new Error('IPC unavailable'))
    render(<SettingsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Unexpected error')
    expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
  })

  it('shows a full-page error when loading settings fails', async () => {
    api.getSettings = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'FilesystemError', message: 'Failed to read settings.' }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('File system error')
    })
    expect(screen.queryByText('Save settings')).not.toBeInTheDocument()
  })

  it('keeps the form visible with an inline alert when saving fails', async () => {
    api.updateSettings = vi
      .fn()
      .mockResolvedValue({ ok: false, error: { code: 'FilesystemError', message: 'Disk full' } })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('File system error')
    })
    expect(screen.getByLabelText('Download directory')).toBeInTheDocument()
    expect(screen.getByLabelText('Enable desktop notifications')).toBeInTheDocument()
  })

  it('updates the directory only through the native selection flow', async () => {
    api.selectDownloadDirectory = vi.fn().mockResolvedValue({
      ok: true,
      data: { ...defaultSettings(), downloadDirectory: 'D:\\Media' }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Choose…' }))

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('D:\\Media')
    })
    expect(api.selectDownloadDirectory).toHaveBeenCalledTimes(1)
  })

  it('keeps unsaved preference edits when choosing a directory', async () => {
    api.selectDownloadDirectory = vi.fn().mockResolvedValue({
      ok: true,
      data: { ...defaultSettings(), downloadDirectory: 'D:\\Media' }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByLabelText('Enable desktop notifications'))
    fireEvent.click(screen.getByRole('button', { name: 'Choose…' }))

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('D:\\Media')
    })
    expect(screen.getByLabelText('Enable desktop notifications')).not.toBeChecked()
  })

  it('saves the selected theme preference', async () => {
    api.updateSettings = vi.fn().mockResolvedValue({
      ok: true,
      data: { ...defaultSettings(), theme: 'dark' }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('radiogroup', { name: 'Theme' })).getByLabelText('System')
    ).toBeChecked()

    fireEvent.click(screen.getByLabelText('Dark'))
    expect(screen.getByLabelText('Dark')).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(api.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ theme: 'dark' })
      )
    })
  })

  it('saves the selected layout direction', async () => {
    api.updateSettings = vi.fn().mockResolvedValue({
      ok: true,
      data: { ...defaultSettings(), direction: 'rtl' }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    const directionGroup = screen.getByRole('radiogroup', { name: 'Layout direction' })
    expect(within(directionGroup).getByLabelText('System')).toBeChecked()

    fireEvent.click(within(directionGroup).getByLabelText('Right to left'))
    expect(within(directionGroup).getByLabelText('Right to left')).toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(api.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ direction: 'rtl' })
      )
    })
  })

  it('saves the selected language and switches the interface without a restart', async () => {
    api.updateSettings = vi.fn().mockResolvedValue({
      ok: true,
      data: { ...defaultSettings(), language: 'ar' }
    })
    render(
      <PreferencesProvider>
        <SettingsPage />
      </PreferencesProvider>
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    const languageGroup = screen.getByRole('radiogroup', { name: 'Language' })
    expect(within(languageGroup).getByLabelText('System')).toBeChecked()

    fireEvent.click(within(languageGroup).getByLabelText('العربية'))
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(api.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ language: 'ar' })
      )
    })
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('ar')
    })
    expect(document.documentElement.dir).toBe('rtl')
    expect(screen.getByRole('heading', { name: 'الإعدادات' })).toBeInTheDocument()
    expect(screen.getByLabelText('مجلد التنزيل')).toHaveValue('C:\\Downloads')
  })

  it('shows an inline error when directory selection fails', async () => {
    api.selectDownloadDirectory = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'FilesystemError', message: 'The selected path is not a directory.' }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Choose…' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('File system error')
    })
  })

  it('clamps out-of-range concurrency values and saves the clamped value', async () => {
    api.updateSettings = vi.fn().mockResolvedValue({ ok: true, data: defaultSettings() })
    render(<SettingsPage />)

    const input = await screen.findByLabelText('Concurrent downloads')

    fireEvent.change(input, { target: { value: '99' } })
    expect(input).toHaveValue(10)

    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(api.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ concurrencyLimit: 10 })
      )
    })
  })

  it('falls back to the default concurrency limit when the field is cleared', async () => {
    render(<SettingsPage />)

    const input = await screen.findByLabelText('Concurrent downloads')

    fireEvent.change(input, { target: { value: '' } })

    expect(input).toHaveValue(1)
  })

  it('keeps proxy fields disabled until the proxy is enabled', async () => {
    render(<SettingsPage />)

    expect(await screen.findByLabelText('Use a proxy')).not.toBeChecked()
    expect(screen.getByLabelText('Proxy URL')).toBeDisabled()
    expect(screen.getByLabelText('Proxy username')).toBeDisabled()
    expect(screen.getByLabelText('Proxy password')).toBeDisabled()

    fireEvent.click(screen.getByLabelText('Use a proxy'))

    expect(screen.getByLabelText('Proxy URL')).toBeEnabled()
    expect(screen.getByLabelText('Proxy username')).toBeEnabled()
    expect(screen.getByLabelText('Proxy password')).toBeEnabled()
  })

  it('saves an enabled proxy with authentication', async () => {
    const proxy = {
      enabled: true,
      url: 'http://127.0.0.1:8080',
      username: 'user',
      password: 'secret'
    }
    api.updateSettings = vi
      .fn()
      .mockResolvedValue({ ok: true, data: { ...defaultSettings(), proxy } })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByLabelText('Use a proxy'))
    fireEvent.change(screen.getByLabelText('Proxy URL'), {
      target: { value: proxy.url }
    })
    fireEvent.change(screen.getByLabelText('Proxy username'), {
      target: { value: proxy.username }
    })
    fireEvent.change(screen.getByLabelText('Proxy password'), {
      target: { value: proxy.password }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(api.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ proxy })
      )
    })
    expect(screen.getByRole('status')).toHaveTextContent('Settings saved.')
  })

  it('shows an inline error and blocks saving for an invalid proxy URL', async () => {
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByLabelText('Use a proxy'))
    fireEvent.change(screen.getByLabelText('Proxy URL'), {
      target: { value: 'file:///C:/proxy' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /proxy URL using http, https/i
    )
    expect(screen.getByLabelText('Proxy URL')).toHaveAttribute('aria-invalid', 'true')
    expect(api.updateSettings).not.toHaveBeenCalled()
  })

  it('clears the proxy error when the URL is edited', async () => {
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByLabelText('Use a proxy'))
    fireEvent.change(screen.getByLabelText('Proxy URL'), {
      target: { value: 'not a url' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Proxy URL'), {
      target: { value: 'http://127.0.0.1:8080' }
    })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('allows disabling the proxy without fixing a stale URL', async () => {
    api.updateSettings = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        ...defaultSettings(),
        proxy: {
          ...defaultSettings().proxy,
          url: 'not a url'
        }
      }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByLabelText('Use a proxy'))
    fireEvent.change(screen.getByLabelText('Proxy URL'), {
      target: { value: 'not a url' }
    })
    fireEvent.click(screen.getByLabelText('Use a proxy'))
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(api.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          proxy: expect.objectContaining({ enabled: false, url: 'not a url' })
        })
      )
    })
  })

  it('rejects credentials embedded in the proxy URL', async () => {
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    })

    fireEvent.click(screen.getByLabelText('Use a proxy'))
    fireEvent.change(screen.getByLabelText('Proxy URL'), {
      target: { value: 'http://user:secret@proxy.example.com:8080' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /username and password fields/i
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent('secret')
    expect(api.updateSettings).not.toHaveBeenCalled()
  })
})

describe('parseConcurrencyLimit', () => {
  it('returns the default for empty or non-numeric input', () => {
    expect(parseConcurrencyLimit('')).toBe(1)
    expect(parseConcurrencyLimit('   ')).toBe(1)
    expect(parseConcurrencyLimit('abc')).toBe(1)
  })

  it('clamps values into the allowed range', () => {
    expect(parseConcurrencyLimit('0')).toBe(1)
    expect(parseConcurrencyLimit('-3')).toBe(1)
    expect(parseConcurrencyLimit('2.9')).toBe(2)
    expect(parseConcurrencyLimit('99')).toBe(10)
  })
})
