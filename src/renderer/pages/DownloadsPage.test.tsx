// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conversion } from '../../shared/types/conversion'
import type { Download } from '../../shared/types/download'
import type { PreloadApi } from '../../shared/types/preload'
import { DownloadsPage, type DownloadSection } from './DownloadsPage'
import { DownloadsStateProvider } from '../state/downloadState'

function createApiMock(): PreloadApi {
  return {
    inspectUrl: vi.fn(),
    startDownload: vi.fn(),
    downloadPlaylist: vi.fn(),
    cancelPlaylist: vi.fn(),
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
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    getDependencies: vi.fn(),
    startConversion: vi.fn(),
    cancelConversion: vi.fn(),
    listConversions: vi.fn().mockResolvedValue({ ok: true, data: [] }),
    onDownloadStateChange: vi.fn(() => () => undefined),
    onDownloadDeleted: vi.fn(() => () => undefined),
    onConversionStateChange: vi.fn(() => () => undefined),
    listInspectionHistory: vi.fn().mockResolvedValue({ ok: true, data: [] }),
    deleteInspectionHistoryEntry: vi.fn().mockResolvedValue({ ok: true, data: true }),
    onInspectionHistoryChange: vi.fn(() => () => undefined),
    onInspectionHistoryDeleted: vi.fn(() => () => undefined)
  }
}

function completedDownload() {
  return {
    id: 'dl-3',
    url: 'https://www.youtube.com/watch?v=abc',
    title: 'Finished Video',
    status: 'completed' as const,
    progress: { percent: 100 },
    fileName: 'video.mp4',
    fileSize: 100 * 1048576,
    destination: 'C:\\Downloads\\video.mp4',
    thumbnail: 'https://img.example.com/thumb.jpg',
    duration: 754,
    resolution: '1920x1080',
    extension: 'mp4',
    videoCodec: 'avc1.640028',
    audioCodec: 'mp4a.40.2',
    fps: 30,
    createdAt: Date.UTC(2026, 7, 12),
    updatedAt: Date.UTC(2026, 7, 12)
  }
}

function downloadingDownload() {
  return {
    id: 'dl-1',
    url: 'https://www.youtube.com/watch?v=abc',
    title: 'Example Video',
    status: 'downloading',
    progress: {
      percent: 42,
      downloadedBytes: 42 * 1048576,
      totalBytes: 100 * 1048576,
      speedBytesPerSecond: 1048576,
      etaSeconds: 58
    },
    createdAt: 1,
    updatedAt: 1
  }
}

function downloadOnDay(
  id: string,
  title: string,
  status: Download['status'],
  daysAgo: number
): Download {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() - daysAgo)
  const timestamp = date.getTime()
  return {
    id,
    url: `https://example.com/${id}`,
    title,
    status,
    progress: {},
    createdAt: timestamp,
    updatedAt: timestamp
  }
}

const groupedSectionCases: Array<{
  section: DownloadSection
  statuses: [Download['status'], Download['status']]
}> = [
  { section: 'downloads', statuses: ['downloading', 'completed'] },
  { section: 'completed', statuses: ['completed', 'completed'] },
  { section: 'cancelled', statuses: ['cancelled', 'cancelled'] },
  { section: 'failed', statuses: ['failed', 'failed'] }
]

function renderSection(section: DownloadSection) {
  return render(
    <DownloadsStateProvider>
      <DownloadsPage section={section} />
    </DownloadsStateProvider>
  )
}

describe('DownloadsPage', () => {
  beforeEach(() => {
    window.mediaDownloader = createApiMock()
  })

  it('shows the empty state when there are no downloads', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [] })

    renderSection('downloads')

    expect(await screen.findByText(/No downloads yet/)).toBeInTheDocument()
  })

  it('lists every download on the Downloads section', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload(), downloadingDownload()]
    })

    renderSection('downloads')

    expect(await screen.findByText('Finished Video')).toBeInTheDocument()
    expect(screen.getByText('Example Video')).toBeInTheDocument()
  })

  it('lists only completed downloads on the Completed section', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload(), downloadingDownload()]
    })

    renderSection('completed')

    expect(await screen.findByText('Finished Video')).toBeInTheDocument()
    expect(screen.queryByText('Example Video')).not.toBeInTheDocument()
  })

  it('lists only active downloads on the Queue section', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload(), downloadingDownload()]
    })

    renderSection('queue')

    expect(await screen.findByText('Example Video')).toBeInTheDocument()
    expect(screen.queryByText('Finished Video')).not.toBeInTheDocument()
  })

  it.each(groupedSectionCases)(
    'groups $section downloads by local day',
    async ({ section, statuses }) => {
      window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
        ok: true,
        data: [
          downloadOnDay(`${section}-today`, 'Today Video', statuses[0], 0),
          downloadOnDay(`${section}-yesterday`, 'Yesterday Video', statuses[1], 1)
        ]
      })

      renderSection(section)

      expect(await screen.findByRole('heading', { name: 'Today', level: 3 })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Yesterday', level: 3 })).toBeInTheDocument()
      expect(screen.getByText('Today Video')).toBeInTheDocument()
      expect(screen.getByText('Yesterday Video')).toBeInTheDocument()
    }
  )

  it('shows an empty state on a dedicated section page with no items', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [downloadingDownload()]
    })

    renderSection('failed')

    expect(await screen.findByText('No failed downloads.')).toBeInTheDocument()
  })

  it('removes a download from the section list when its status changes', async () => {
    const active = downloadingDownload()
    let listener: ((download: typeof active) => void) | undefined
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({ ok: true, data: [active] })
    window.mediaDownloader.onDownloadStateChange = vi.fn((callback) => {
      listener = callback as typeof listener
      return () => undefined
    })

    renderSection('queue')

    expect(await screen.findByText('Example Video')).toBeInTheDocument()

    act(() => listener?.({ ...active, status: 'completed' }))

    expect(await screen.findByText('No downloads in the queue.')).toBeInTheDocument()
  })

  it('displays download progress and a cancel action for an active download', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [downloadingDownload()] })

    renderSection('queue')

    expect(await screen.findByText('Example Video')).toBeInTheDocument()
    expect(await screen.findByText(/42%/)).toBeInTheDocument()
    expect(screen.getByText(/42 MB \/ 100 MB/)).toBeInTheDocument()
    expect(screen.getByText(/1 MB\/s/)).toBeInTheDocument()
    expect(screen.getByText(/ETA 00:58/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it.each(['completed', 'cancelled', 'failed'] as const)(
    'offers Delete for %s downloads',
    async (status) => {
      const download: Download =
        status === 'completed'
          ? completedDownload()
          : {
              ...downloadingDownload(),
              id: `dl-${status}`,
              title: `${status} Video`,
              status,
              progress: {},
              error:
                status === 'failed'
                  ? { code: 'NetworkError', message: 'The network request failed.' }
                  : undefined
            }
      window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
        ok: true,
        data: [download]
      })
      window.mediaDownloader.deleteDownload = vi
        .fn()
        .mockResolvedValue({ ok: true, data: true })

      renderSection(status === 'completed' ? 'completed' : status)

      fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
      await act(async () => {})

      expect(window.mediaDownloader.deleteDownload).toHaveBeenCalledWith(download.id)
    }
  )

  it('removes a download when a deletion event arrives', async () => {
    const completed = completedDownload()
    let listener: ((download: Download) => void) | undefined
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completed]
    })
    window.mediaDownloader.onDownloadDeleted = vi.fn((callback) => {
      listener = callback
      return () => undefined
    })

    renderSection('completed')

    expect(await screen.findByText('Finished Video')).toBeInTheDocument()
    act(() => listener?.(completed))

    expect(await screen.findByText('No completed downloads.')).toBeInTheDocument()
  })

  it('shows an error when deleting a download fails', async () => {    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload()]
    })
    window.mediaDownloader.deleteDownload = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'FilesystemError', message: 'Failed to delete history entry.' }
    })

    renderSection('completed')

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    await act(async () => {})

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to delete history entry.')
    expect(screen.getByText('Finished Video')).toBeInTheDocument()
  })

  it('keeps the download when removal is cancelled', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload()]
    })
    window.mediaDownloader.deleteDownload = vi.fn()

    renderSection('completed')

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.mediaDownloader.deleteDownload).not.toHaveBeenCalled()
    expect(screen.getByText('Finished Video')).toBeInTheDocument()
  })

  it('opens row actions from the context menu', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload()]
    })
    window.mediaDownloader.openFile = vi.fn().mockResolvedValue({ ok: true, data: undefined })

    renderSection('completed')

    const title = await screen.findByText('Finished Video')
    fireEvent.contextMenu(title.closest('.download-item')!)
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('menuitem', { name: 'Open file' }))
    expect(window.mediaDownloader.openFile).toHaveBeenCalledWith('C:\\Downloads\\video.mp4')
  })

  it('routes context-menu deletion through the confirmation dialog', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload()]
    })

    renderSection('completed')

    const title = await screen.findByText('Finished Video')
    fireEvent.contextMenu(title.closest('.download-item')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))

    expect(screen.getByRole('dialog', { name: 'Remove download?' })).toBeInTheDocument()
  })

  it('renders two same-video downloads with different formats as independent items', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'dl-1080p',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Example Video',
          status: 'downloading',
          formatId: '137',
          progress: { percent: 45 },
          createdAt: 1,
          updatedAt: 1
        },
        {
          id: 'dl-720p',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Example Video',
          status: 'downloading',
          formatId: '18',
          progress: { percent: 20 },
          createdAt: 1,
          updatedAt: 1
        }
      ]
    })

    renderSection('queue')

    expect(await screen.findAllByText('Example Video')).toHaveLength(2)
    expect(screen.getByText(/45%/)).toBeInTheDocument()
    expect(screen.getByText(/20%/)).toBeInTheDocument()
  })

  it('cancels a download', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [downloadingDownload()] })
    window.mediaDownloader.cancelDownload = vi
      .fn()
      .mockResolvedValue({ ok: true, data: { ...downloadingDownload(), status: 'cancelled' } })

    renderSection('queue')

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(window.mediaDownloader.cancelDownload).toHaveBeenCalledWith('dl-1')
  })

  it('offers pause for an active download and resumes a paused download', async () => {
    const active = downloadingDownload()
    let listener: ((download: typeof active) => void) | undefined
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({ ok: true, data: [active] })
    window.mediaDownloader.onDownloadStateChange = vi.fn((callback) => {
      listener = callback as typeof listener
      return () => undefined
    })
    window.mediaDownloader.pauseDownload = vi.fn().mockResolvedValue({
      ok: true,
      data: { ...active, status: 'paused' }
    })
    window.mediaDownloader.resumeDownload = vi.fn().mockResolvedValue({
      ok: true,
      data: { ...active, status: 'downloading' }
    })

    renderSection('queue')

    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }))
    expect(window.mediaDownloader.pauseDownload).toHaveBeenCalledWith('dl-1')

    act(() => listener?.({ ...active, status: 'paused' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Resume' }))

    expect(window.mediaDownloader.resumeDownload).toHaveBeenCalledWith('dl-1')
  })

  it('offers retry for a failed download', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'dl-2',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Broken Video',
          status: 'failed',
          progress: {},
          error: { code: 'NetworkError', message: 'The network request failed.' },
          createdAt: 1,
          updatedAt: 1
        }
      ]
    })
    window.mediaDownloader.retryDownload = vi
      .fn()
      .mockResolvedValue({ ok: true, data: { ...downloadingDownload(), id: 'dl-2' } })

    renderSection('failed')

    expect(await screen.findByText('Broken Video')).toBeInTheDocument()
    expect(screen.getByText(/NetworkError: The network request failed/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(window.mediaDownloader.retryDownload).toHaveBeenCalledWith('dl-2')
  })

  it('offers opening the file for a completed download', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'dl-3',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Finished Video',
          status: 'completed',
          progress: { percent: 100 },
          fileName: 'video.mp4',
          destination: 'C:\\Downloads\\video.mp4',
          createdAt: 1,
          updatedAt: 1
        }
      ]
    })
    window.mediaDownloader.openFile = vi.fn().mockResolvedValue({ ok: true, data: undefined })

    renderSection('completed')

    fireEvent.click(await screen.findByRole('button', { name: 'Open file' }))

    expect(window.mediaDownloader.openFile).toHaveBeenCalledWith('C:\\Downloads\\video.mp4')
  })

  it('opens the file location for a completed download', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'dl-3',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Finished Video',
          status: 'completed',
          progress: { percent: 100 },
          destination: 'C:\\Downloads\\video.mp4',
          createdAt: 1,
          updatedAt: 1
        }
      ]
    })
    window.mediaDownloader.openFileLocation = vi
      .fn()
      .mockResolvedValue({ ok: true, data: undefined })

    renderSection('completed')

    fireEvent.click(await screen.findByRole('button', { name: 'Open File Location' }))

    expect(window.mediaDownloader.openFileLocation).toHaveBeenCalledWith('C:\\Downloads\\video.mp4')
  })

  it('opens the file location for a converted audio item', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.listConversions = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'cv-1',
          type: 'extractAudio',
          input: 'C:\\Downloads\\video.mp4',
          output: 'C:\\Downloads\\video.mp3',
          status: 'completed',
          progress: { processedMs: 0 },
          title: 'Finished Video',
          createdAt: 2,
          updatedAt: 2
        }
      ]
    })
    window.mediaDownloader.openFileLocation = vi
      .fn()
      .mockResolvedValue({ ok: true, data: undefined })

    renderSection('completed')

    const buttons = await screen.findAllByRole('button', { name: 'Open File Location' })
    fireEvent.click(buttons[1]!)

    expect(window.mediaDownloader.openFileLocation).toHaveBeenCalledWith('C:\\Downloads\\video.mp3')
  })

  it('shows the file name and size for a completed download', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'dl-3',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Finished Video',
          status: 'completed',
          progress: { percent: 100 },
          fileName: 'video.mp4',
          fileSize: 100 * 1048576,
          destination: 'C:\\Downloads\\video.mp4',
          createdAt: 1,
          updatedAt: 1
        }
      ]
    })

    renderSection('completed')

    expect(await screen.findByText('video.mp4')).toBeInTheDocument()
    expect(screen.getByText('video.mp4').closest('.download-meta')).toHaveTextContent(
      'video.mp4 · 100 MB'
    )
  })

  it('shows the thumbnail and metadata for a completed download', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload()]
    })

    renderSection('completed')

    const image = await screen.findByRole('img', { name: 'Finished Video' })
    expect(image).toHaveAttribute('src', 'https://img.example.com/thumb.jpg')
    expect(screen.getByText('Duration')).toBeInTheDocument()
    expect(screen.getByText('12:34')).toBeInTheDocument()
    expect(screen.getByText('Resolution')).toBeInTheDocument()
    expect(screen.getByText('1920x1080')).toBeInTheDocument()
    expect(screen.getByText('Format')).toBeInTheDocument()
    expect(screen.getByText('MP4')).toBeInTheDocument()
    expect(screen.getByText('Video codec')).toBeInTheDocument()
    expect(screen.getByText('avc1.640028')).toBeInTheDocument()
    expect(screen.getByText('Audio codec')).toBeInTheDocument()
    expect(screen.getByText('mp4a.40.2')).toBeInTheDocument()
    expect(screen.getByText('FPS')).toBeInTheDocument()
    expect(screen.getByText('30')).toBeInTheDocument()
    expect(screen.getByText('Downloaded')).toBeInTheDocument()
    expect(screen.getByText('2026-08-12')).toBeInTheDocument()
    expect(screen.getByText('Location')).toBeInTheDocument()
    expect(screen.getByText('C:\\Downloads\\video.mp4')).toBeInTheDocument()
  })

  it('isolates mixed-direction titles, file names, and locations', async () => {
    const title = 'العربية English Trailer'
    const fileName = 'ملف عربي.mp4'
    const destination = `C:\\Downloads\\${fileName}`
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [{ ...completedDownload(), title, fileName, destination }]
    })

    renderSection('completed')

    const renderedTitle = await screen.findByText(title)
    expect(renderedTitle.tagName).toBe('BDI')
    expect(renderedTitle).toHaveAttribute('dir', 'auto')
    expect(renderedTitle.closest('.download-title')).toHaveAttribute('title', title)

    const renderedFile = screen.getByText(fileName)
    expect(renderedFile.tagName).toBe('BDI')
    expect(renderedFile).toHaveAttribute('dir', 'auto')
    expect(renderedFile).toHaveAttribute('title', fileName)

    const renderedLocation = screen.getByText(destination)
    expect(renderedLocation.tagName).toBe('BDI')
    expect(renderedLocation).toHaveAttribute('dir', 'auto')
    expect(renderedLocation.closest('dd')).toHaveAttribute('title', destination)
  })

  it('falls back to the download directory when no destination is stored', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          ...completedDownload(),
          destination: undefined,
          directory: 'C:\\Downloads'
        }
      ]
    })

    renderSection('completed')

    expect(await screen.findByText('Location')).toBeInTheDocument()
    expect(screen.getByText('C:\\Downloads')).toBeInTheDocument()
  })

  it('omits Location when the record has no path', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          ...completedDownload(),
          destination: undefined,
          directory: undefined
        }
      ]
    })

    renderSection('completed')

    expect(await screen.findByText('Finished Video')).toBeInTheDocument()
    expect(screen.queryByText('Location')).not.toBeInTheDocument()
  })

  it('shows a fallback when a completed download has no thumbnail', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [{ ...completedDownload(), thumbnail: undefined }]
    })

    renderSection('completed')

    expect(await screen.findByText('No thumbnail')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Finished Video')).toBeInTheDocument()
  })

  it('hides the thumbnail when it fails to load', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [completedDownload()]
    })

    renderSection('completed')

    const image = await screen.findByRole('img', { name: 'Finished Video' })
    fireEvent.error(image)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('No thumbnail')).toBeInTheDocument()
  })

  it('renders a completed download missing metadata and thumbnail', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'dl-3',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Finished Video',
          status: 'completed',
          progress: { percent: 100 },
          fileName: 'video.mp4',
          fileSize: 100 * 1048576,
          destination: 'C:\\Downloads\\video.mp4',
          createdAt: Date.UTC(2026, 7, 12),
          updatedAt: Date.UTC(2026, 7, 12)
        }
      ]
    })

    renderSection('completed')

    expect(await screen.findByText('Finished Video')).toBeInTheDocument()
    expect(screen.getByText('video.mp4').closest('.download-meta')).toHaveTextContent(
      'video.mp4 · 100 MB'
    )
    expect(screen.getByText('No thumbnail')).toBeInTheDocument()
    expect(screen.getByText('Downloaded')).toBeInTheDocument()
    expect(screen.getByText('2026-08-12')).toBeInTheDocument()
    expect(screen.queryByText('Duration')).not.toBeInTheDocument()
    expect(screen.queryByText('Resolution')).not.toBeInTheDocument()
  })

  it('clears the history and updates the list', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'dl-1',
          url: 'https://www.youtube.com/watch?v=abc',
          title: 'Finished Video',
          status: 'completed',
          progress: { percent: 100 },
          createdAt: 1,
          updatedAt: 1
        }
      ]
    })
    window.mediaDownloader.clearHistory = vi.fn().mockResolvedValue({ ok: true, data: [] })

    renderSection('downloads')

    fireEvent.click(await screen.findByRole('button', { name: 'Clear history' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear all history' }))

    expect(window.mediaDownloader.clearHistory).toHaveBeenCalled()
    expect(await screen.findByText(/No downloads yet/)).toBeInTheDocument()
  })

  it('starts a conversion from a completed download', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.startConversion = vi
      .fn()
      .mockResolvedValue({ ok: true, data: {} })

    renderSection('completed')

    fireEvent.click(await screen.findByRole('button', { name: 'Convert' }))

    expect(window.mediaDownloader.startConversion).toHaveBeenCalledWith({
      type: 'convert',
      videoCodec: 'h264',
      audioCodec: 'copy',
      input: 'C:\\Downloads\\video.mp4',
      title: 'Finished Video',
      thumbnail: 'https://img.example.com/thumb.jpg',
      duration: 754
    })
  })

  it('starts an audio extraction from a completed download', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.startConversion = vi
      .fn()
      .mockResolvedValue({ ok: true, data: {} })

    renderSection('completed')

    const select = await screen.findByLabelText('Conversion format')
    fireEvent.change(select, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Convert' }))

    expect(window.mediaDownloader.startConversion).toHaveBeenCalledWith({
      type: 'extractAudio',
      audioCodec: 'mp3',
      input: 'C:\\Downloads\\video.mp4',
      title: 'Finished Video',
      thumbnail: 'https://img.example.com/thumb.jpg',
      duration: 754
    })
  })

  it('shows conversion progress and cancels it', async () => {
    let listener: ((conversion: Conversion) => void) | undefined
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.onConversionStateChange = vi.fn((cb) => {
      listener = cb
      return () => undefined
    })
    window.mediaDownloader.cancelConversion = vi
      .fn()
      .mockResolvedValue({ ok: true, data: {} })

    renderSection('completed')

    await act(async () => {
      listener?.({
        id: 'cv-1',
        type: 'extractAudio',
        input: 'C:\\Downloads\\video.mp4',
        output: 'C:\\Downloads\\video.mp3',
        status: 'running',
        progress: { processedMs: 0 },
        createdAt: 2,
        updatedAt: 2
      })
    })

    expect(screen.getByText(/Converting…/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(window.mediaDownloader.cancelConversion).toHaveBeenCalledWith('cv-1')
  })

  it('shows the converted audio output and opens it', async () => {
    let listener: ((conversion: Conversion) => void) | undefined
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.onConversionStateChange = vi.fn((cb) => {
      listener = cb
      return () => undefined
    })
    window.mediaDownloader.openFile = vi.fn().mockResolvedValue({ ok: true, data: undefined })

    renderSection('completed')

    await act(async () => {
      listener?.({
        id: 'cv-1',
        type: 'extractAudio',
        input: 'C:\\Downloads\\video.mp4',
        output: 'C:\\Downloads\\video.mp3',
        status: 'completed',
        progress: { processedMs: 0 },
        title: 'Finished Video',
        thumbnail: 'https://img.example.com/thumb.jpg',
        duration: 754,
        fileSize: 5 * 1048576,
        createdAt: 2,
        updatedAt: 2
      })
    })

    expect(screen.getByText('Converted files')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Audio thumbnail' })).toHaveAttribute(
      'src',
      'https://img.example.com/thumb.jpg'
    )
    expect(screen.getByText('MP3')).toBeInTheDocument()
    expect(screen.getByText('5 MB')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Open converted file' }))

    expect(window.mediaDownloader.openFile).toHaveBeenCalledWith('C:\\Downloads\\video.mp3')
  })

  it('shows completed video conversions with an open action', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.listConversions = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'cv-video',
          type: 'convert',
          input: 'C:\\Downloads\\video.mp4',
          output: 'C:\\Downloads\\video [converted].mp4',
          status: 'completed',
          progress: { processedMs: 0 },
          title: 'Finished Video',
          thumbnail: 'https://img.example.com/thumb.jpg',
          duration: 754,
          fileSize: 5 * 1048576,
          createdAt: 2,
          updatedAt: 2
        }
      ]
    })
    window.mediaDownloader.openFile = vi.fn().mockResolvedValue({ ok: true, data: undefined })

    renderSection('completed')

    const convertedFiles = (await screen.findByText('Converted files')).closest('.converted-list')
    expect(convertedFiles).not.toBeNull()
    expect(within(convertedFiles as HTMLElement).getByText('Video')).toBeInTheDocument()
    expect(within(convertedFiles as HTMLElement).getByText('MP4')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Open converted file' }))

    expect(window.mediaDownloader.openFile).toHaveBeenCalledWith(
      'C:\\Downloads\\video [converted].mp4'
    )
  })

  it('shows one entry when completed conversions share an output path', async () => {
    const base = {
      type: 'extractAudio' as const,
      input: 'C:\\Downloads\\video.mp4',
      output: 'C:\\Downloads\\video.mp3',
      status: 'completed' as const,
      progress: { processedMs: 0 },
      createdAt: 1,
      updatedAt: 1
    }
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.listConversions = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        { ...base, id: 'cv-old' },
        { ...base, id: 'cv-new', createdAt: 2, updatedAt: 2 }
      ]
    })

    renderSection('completed')

    expect(await screen.findByText('Converted files')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Open converted file' })).toHaveLength(1)
  })

  it('restores persisted converted audio under its source download', async () => {
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [completedDownload()] })
    window.mediaDownloader.listConversions = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'cv-1',
          type: 'extractAudio',
          input: 'C:\\Downloads\\video.mp4',
          output: 'C:\\Downloads\\video.mp3',
          status: 'completed',
          progress: { processedMs: 0 },
          title: 'Finished Video',
          thumbnail: 'https://img.example.com/thumb.jpg',
          duration: 754,
          fileSize: 5 * 1048576,
          createdAt: Date.UTC(2026, 7, 12),
          updatedAt: Date.UTC(2026, 7, 12)
        }
      ]
    })
    window.mediaDownloader.openFile = vi.fn().mockResolvedValue({ ok: true, data: undefined })

    renderSection('completed')

    expect(await screen.findByText('Converted files')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Audio thumbnail' })).toHaveAttribute(
      'src',
      'https://img.example.com/thumb.jpg'
    )
    expect(screen.getByText('MP3')).toBeInTheDocument()
    expect(screen.getAllByText('2026-08-12').length).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByRole('button', { name: 'Open converted file' }))

    expect(window.mediaDownloader.openFile).toHaveBeenCalledWith('C:\\Downloads\\video.mp3')
  })

  it('groups playlist downloads under a playlist header with aggregate progress', async () => {
    const entry = (id: string, status: Download['status'], playlistIndex: number): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: `Video ${playlistIndex}`,
      status,
      progress: {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex,
      playlistCount: 3,
      createdAt: 1,
      updatedAt: 1
    })
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        entry('dl-1', 'downloading', 1),
        entry('dl-2', 'queued', 2),
        { ...downloadingDownload(), id: 'dl-standalone' }
      ]
    })

    renderSection('queue')

    expect(await screen.findByText('My Playlist')).toBeInTheDocument()
    expect(screen.getByText('0 of 3 videos · 0%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel playlist' })).toBeInTheDocument()
    expect(screen.getByText('Video 1')).toBeInTheDocument()
    expect(screen.getByText('Video 2')).toBeInTheDocument()
    expect(screen.getByText('Example Video')).toBeInTheDocument()
  })

  it('clears only queued downloads through the queue action', async () => {
    const queued = {
      ...downloadingDownload(),
      id: 'dl-2',
      title: 'Queued Video',
      status: 'queued' as const,
      progress: {}
    }
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [downloadingDownload(), queued]
    })
    window.mediaDownloader.clearQueue = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [downloadingDownload()] })

    renderSection('queue')

    fireEvent.click(await screen.findByRole('button', { name: 'Clear queue' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear queued downloads' }))

    await waitFor(() => {
      expect(window.mediaDownloader.clearQueue).toHaveBeenCalledTimes(1)
      expect(screen.getByText('Example Video')).toBeInTheDocument()
      expect(screen.queryByText('Queued Video')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Clear queue' })).not.toBeInTheDocument()
    })
  })

  it('does not show Clear queue when only active downloads exist', async () => {
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [downloadingDownload()]
    })

    renderSection('queue')

    expect(await screen.findByText('Example Video')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear queue' })).not.toBeInTheDocument()
  })

  it('shows the aggregate playlist progress while entries download', async () => {
    const entry = (id: string, status: Download['status'], percent?: number): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: `Video ${id}`,
      status,
      progress: percent !== undefined ? { percent } : {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: 1,
      playlistCount: 2,
      createdAt: 1,
      updatedAt: 1
    })
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [entry('dl-1', 'downloading', 50), entry('dl-2', 'queued')]
    })

    renderSection('queue')

    expect(await screen.findByText('My Playlist')).toBeInTheDocument()
    expect(screen.getByText('0 of 2 videos · 25%')).toBeInTheDocument()
    expect(screen.getByText(/50%/)).toBeInTheDocument()
    expect(screen.getByText('0%')).toBeInTheDocument()
  })

  it('counts skipped entries and uses the latest playlist run totals', async () => {
    const oldEntry = (id: string, index: number): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=old-${id}`,
      title: `Old ${index}`,
      status: 'completed',
      progress: { percent: 100 },
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistRunId: 'run-0',
      playlistIndex: index,
      playlistCount: 3,
      createdAt: 1,
      updatedAt: 1
    })
    const newEntry: Download = {
      id: 'dl-new',
      url: 'https://www.youtube.com/watch?v=new',
      title: 'New video',
      status: 'completed',
      progress: { percent: 100 },
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistRunId: 'run-1',
      playlistIndex: 2,
      playlistCount: 2,
      playlistSkipped: 1,
      createdAt: 2,
      updatedAt: 2
    }
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [oldEntry('dl-old-1', 1), oldEntry('dl-old-2', 2), newEntry]
    })

    renderSection('completed')

    expect(
      await screen.findByText('2 of 2 videos · 100% · 1 skipped')
    ).toBeInTheDocument()
  })

  it("keeps each day group's own playlist aggregate", async () => {
    const now = Date.now()
    const oldEntry = (id: string, index: number): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=old-${id}`,
      title: `Old ${index}`,
      status: 'completed',
      progress: { percent: 100 },
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistRunId: 'run-0',
      playlistIndex: index,
      playlistCount: 3,
      createdAt: now - 86_400_000,
      updatedAt: now - 86_400_000
    })
    const newEntry: Download = {
      id: 'dl-new',
      url: 'https://www.youtube.com/watch?v=new',
      title: 'New video',
      status: 'completed',
      progress: { percent: 100 },
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistRunId: 'run-1',
      playlistIndex: 1,
      playlistCount: 2,
      playlistSkipped: 1,
      createdAt: now,
      updatedAt: now
    }
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [oldEntry('dl-old-1', 1), oldEntry('dl-old-2', 2), newEntry]
    })

    renderSection('completed')

    expect(await screen.findByText('2 of 3 videos · 67%')).toBeInTheDocument()
    expect(
      screen.getByText('2 of 2 videos · 100% · 1 skipped')
    ).toBeInTheDocument()
  })

  it('shows a progress bar for every active playlist entry even without progress data yet', async () => {
    const entry = (id: string, status: Download['status'], percent?: number): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: `Video ${id}`,
      status,
      progress: percent !== undefined ? { percent } : {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: 1,
      playlistCount: 3,
      createdAt: 1,
      updatedAt: 1
    })
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [entry('dl-1', 'queued'), entry('dl-2', 'inspecting'), entry('dl-3', 'downloading', 66)]
    })

    renderSection('queue')

    expect(await screen.findByText('My Playlist')).toBeInTheDocument()
    expect(screen.getAllByText('0%')).toHaveLength(2)
    expect(screen.getByText(/66%/)).toBeInTheDocument()
  })

  it('updates the per-video progress bar when progress events arrive', async () => {
    const entry = (percent?: number): Download => ({
      id: 'dl-1',
      url: 'https://www.youtube.com/watch?v=v1',
      title: 'Video One',
      status: 'downloading',
      progress: percent !== undefined ? { percent } : {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: 1,
      playlistCount: 1,
      createdAt: 1,
      updatedAt: 1
    })
    let listener: ((download: Download) => void) | undefined
    window.mediaDownloader.listDownloads = vi
      .fn()
      .mockResolvedValue({ ok: true, data: [entry(10)] })
    window.mediaDownloader.onDownloadStateChange = vi.fn((callback) => {
      listener = callback as typeof listener
      return () => undefined
    })

    renderSection('queue')

    expect((await screen.findAllByText(/10%/)).length).toBeGreaterThanOrEqual(1)

    act(() => listener?.({ ...entry(60), status: 'downloading' }))

    expect((await screen.findAllByText(/60%/)).length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText(/10%/)).not.toBeInTheDocument()
  })

  it('shows a Retrying indicator while a playlist entry is being retried', async () => {
    const entry: Download = {
      id: 'dl-1',
      url: 'https://www.youtube.com/watch?v=v1',
      title: 'Video One',
      status: 'queued',
      progress: {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: 1,
      playlistCount: 1,
      retryCount: 2,
      createdAt: 1,
      updatedAt: 1
    }
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({ ok: true, data: [entry] })

    renderSection('queue')

    expect(await screen.findByText(/Retrying \(2\)/)).toBeInTheDocument()
  })

  it('cancels the whole playlist through the playlist-level action', async () => {
    const entry = (id: string, status: Download['status']): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: id,
      status,
      progress: {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: 1,
      playlistCount: 2,
      createdAt: 1,
      updatedAt: 1
    })
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [entry('dl-1', 'downloading'), entry('dl-2', 'queued')]
    })
    window.mediaDownloader.cancelPlaylist = vi.fn().mockResolvedValue({ ok: true, data: undefined })

    renderSection('queue')

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel playlist' }))

    expect(window.mediaDownloader.cancelPlaylist).toHaveBeenCalledWith('PL123')
  })

  it('does not show the playlist cancel action once every entry is terminal', async () => {
    const entry = (id: string): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: id,
      status: 'completed',
      progress: { percent: 100 },
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: 1,
      playlistCount: 2,
      createdAt: 1,
      updatedAt: 1
    })
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [entry('dl-1'), entry('dl-2')]
    })

    renderSection('completed')

    expect(await screen.findByText('2 of 2 videos · 100%')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel playlist' })).not.toBeInTheDocument()
  })
  it('shows completed playlist videos in the queue counter even though they left the queue', async () => {
    const entry = (id: string, status: Download['status'], percent?: number): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: `Video ${id}`,
      status,
      progress: percent !== undefined ? { percent } : {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: 1,
      playlistCount: 3,
      createdAt: 1,
      updatedAt: 1
    })
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        entry('dl-done', 'completed'),
        entry('dl-active', 'downloading', 50),
        entry('dl-waiting', 'queued')
      ]
    })

    renderSection('queue')

    expect(await screen.findByText('My Playlist')).toBeInTheDocument()
    expect(screen.getByText((content) => content.startsWith('1 of 3 videos'))).toBeInTheDocument()
  })

  it('groups non-adjacent entries of the same playlist into one group', async () => {
    const entry = (id: string, status: Download['status'], index: number): Download => ({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: `Video ${index}`,
      status,
      progress: {},
      playlistId: 'PL123',
      playlistTitle: 'My Playlist',
      playlistIndex: index,
      playlistCount: 3,
      createdAt: 1,
      updatedAt: 1
    })
    window.mediaDownloader.listDownloads = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        entry('dl-1', 'downloading', 1),
        { ...downloadingDownload(), id: 'dl-standalone' },
        entry('dl-2', 'queued', 2)
      ]
    })

    renderSection('queue')

    expect(await screen.findAllByText('My Playlist')).toHaveLength(1)
    expect(screen.getByText((content) => content.startsWith('0 of 3 videos'))).toBeInTheDocument()
    expect(screen.getByText('Video 2')).toBeInTheDocument()
    expect(screen.getByText('Example Video')).toBeInTheDocument()
  })
})
