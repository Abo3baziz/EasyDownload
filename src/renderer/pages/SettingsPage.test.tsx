// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppSettings } from '../../shared/types/settings'
import type { PreloadApi } from '../../shared/types/preload'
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
    direction: 'system'
  }
}

describe('SettingsPage', () => {
  let api: PreloadApi

  beforeEach(() => {
    api = createApiMock()
    window.mediaDownloader = api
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

    expect(await screen.findByRole('alert')).toHaveTextContent('DependencyError')
    expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeInTheDocument()
  })

  it('shows an inline error when the dependency check rejects', async () => {
    api.getDependencies = vi.fn().mockRejectedValue(new Error('IPC unavailable'))
    render(<SettingsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('UnknownError')
    expect(screen.getByLabelText('Download directory')).toHaveValue('C:\\Downloads')
  })

  it('shows a full-page error when loading settings fails', async () => {
    api.getSettings = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'FilesystemError', message: 'Failed to read settings.' }
    })
    render(<SettingsPage />)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('FilesystemError')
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
      expect(screen.getByRole('alert')).toHaveTextContent('FilesystemError')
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
      expect(screen.getByRole('alert')).toHaveTextContent('FilesystemError')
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
