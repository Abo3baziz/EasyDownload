// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Download } from '../../shared/types/download'
import type { PreloadApi } from '../../shared/types/preload'
import { ConsoleStatusBar } from './ConsoleStatusBar'
import { DownloadsStateProvider } from '../state/downloadState'

function createApiMock(downloads: Download[]): PreloadApi {
  return {
    inspectUrl: vi.fn(),
    startDownload: vi.fn(),
    pauseDownload: vi.fn(),
    resumeDownload: vi.fn(),
    cancelDownload: vi.fn(),
    deleteDownload: vi.fn(),
    retryDownload: vi.fn(),
    getDownload: vi.fn(),
    listDownloads: vi.fn().mockResolvedValue({ ok: true, data: downloads }),
    clearHistory: vi.fn(),
    clearQueue: vi.fn(),
    selectDownloadDirectory: vi.fn(),
    openFile: vi.fn(),
    openDirectory: vi.fn(),
    openFileLocation: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    getDependencies: vi.fn(),
    startConversion: vi.fn(),
    cancelConversion: vi.fn(),
    downloadPlaylist: vi.fn(),
    cancelPlaylist: vi.fn(),
    listConversions: vi.fn().mockResolvedValue({ ok: true, data: [] }),
    onDownloadStateChange: vi.fn(() => () => undefined),
    onDownloadDeleted: vi.fn(() => () => undefined),
    onConversionStateChange: vi.fn(() => () => undefined),
    listInspectionHistory: vi.fn(),
    deleteInspectionHistoryEntry: vi.fn(),
    onInspectionHistoryChange: vi.fn(() => () => undefined),
    onInspectionHistoryDeleted: vi.fn(() => () => undefined)
  }
}

function download(overrides: Partial<Download> = {}): Download {
  return {
    id: 'dl-1',
    url: 'https://example.com/watch?v=1',
    title: 'Example Video',
    status: 'downloading',
    progress: { percent: 64 },
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

async function renderBar(downloads: Download[]) {
  window.mediaDownloader = createApiMock(downloads)
  render(
    <DownloadsStateProvider>
      <ConsoleStatusBar />
    </DownloadsStateProvider>
  )
  await waitFor(() => expect(screen.getByText('On air')).toBeInTheDocument())
}

describe('ConsoleStatusBar', () => {
  beforeEach(() => {
    window.mediaDownloader = createApiMock([])
  })

  it('shows the active transfer and queue counts', async () => {
    await renderBar([
      download(),
      download({ id: 'dl-2', title: 'Queued Video', status: 'queued', progress: {} }),
      download({ id: 'dl-3', title: 'Done', status: 'completed', progress: {} })
    ])

    expect(screen.getByText('Example Video')).toBeInTheDocument()
    expect(screen.getByText('64%')).toBeInTheDocument()
    expect(screen.getByText('2').closest('span')).toHaveTextContent('2 queue')
    expect(screen.getByText('1').closest('span')).toHaveTextContent('1 done')
  })

  it('falls back to the URL and zero percent when metadata is missing', async () => {
    await renderBar([
      download({ title: undefined, progress: {} }),
      download({ id: 'dl-2', title: 'Broken', status: 'failed', progress: {} })
    ])

    expect(screen.getByText('https://example.com/watch?v=1')).toBeInTheDocument()
    expect(screen.getByText('0%')).toBeInTheDocument()
    expect(screen.getByText('failed').parentElement).toHaveTextContent('1 failed')
  })

  it('shows standby when no transfer is active', async () => {
    window.mediaDownloader = createApiMock([])
    render(
      <DownloadsStateProvider>
        <ConsoleStatusBar />
      </DownloadsStateProvider>
    )

    expect(await screen.findByText('Standby')).toBeInTheDocument()
    expect(screen.getByText('No active transfer')).toBeInTheDocument()
  })
})
