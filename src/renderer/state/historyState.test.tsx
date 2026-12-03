// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HistoryEntry } from '../../shared/types/history'
import type { IpcResult } from '../../shared/types/ipc'
import type { PreloadApi } from '../../shared/types/preload'
import { HistoryStateProvider, useHistoryState } from './historyState'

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
    listDownloads: vi.fn().mockResolvedValue({ ok: true, data: [] }),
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

function entry(id: string, createdAt: number): HistoryEntry {
  return {
    id,
    url: `https://example.com/${id}`,
    operation: 'INSPECTED',
    createdAt
  }
}

function Probe() {
  const { entries, loaded, error } = useHistoryState()
  return (
    <ul>
      <li data-testid="loaded">{String(loaded)}</li>
      <li data-testid="error">{error?.code ?? 'none'}</li>
      {entries.map((item) => (
        <li key={item.id} data-testid="history-entry">
          {item.id}:{item.createdAt}
        </li>
      ))}
    </ul>
  )
}

describe('HistoryStateProvider snapshot reconciliation', () => {
  let api: PreloadApi
  let emitUpdate: ((entry: HistoryEntry) => void) | undefined
  let emitDelete: ((entry: HistoryEntry) => void) | undefined

  beforeEach(() => {
    api = createApiMock()
    emitUpdate = undefined
    emitDelete = undefined
    api.onInspectionHistoryChange = vi.fn((listener) => {
      emitUpdate = listener
      return () => undefined
    })
    api.onInspectionHistoryDeleted = vi.fn((listener) => {
      emitDelete = listener
      return () => undefined
    })
    window.mediaDownloader = api
  })

  it('keeps a refresh received while loading and drops entries deleted while loading', async () => {
    let resolveList!: (value: IpcResult<HistoryEntry[]>) => void
    api.listInspectionHistory = vi.fn(
      () =>
        new Promise<IpcResult<HistoryEntry[]>>((resolve) => {
          resolveList = resolve
        })
    )

    render(
      <HistoryStateProvider>
        <Probe />
      </HistoryStateProvider>
    )
    await act(async () => {})

    act(() => {
      emitUpdate?.(entry('refreshed', 200))
      emitDelete?.(entry('deleted', 50))
      emitUpdate?.(entry('deleted', 300))
    })

    await act(async () => {
      resolveList({ ok: true, data: [entry('refreshed', 100), entry('deleted', 50)] })
    })

    expect(await screen.findByText('refreshed:200')).toBeInTheDocument()
    expect(screen.queryByText('deleted:50')).not.toBeInTheDocument()
    expect(screen.queryByText('deleted:300')).not.toBeInTheDocument()
    expect(screen.getByTestId('loaded')).toHaveTextContent('true')
  })

  it('finishes loading with an error when the list request rejects', async () => {
    api.listInspectionHistory = vi.fn().mockRejectedValue(new Error('IPC unavailable'))

    render(
      <HistoryStateProvider>
        <Probe />
      </HistoryStateProvider>
    )

    await act(async () => {})

    expect(screen.getByTestId('loaded')).toHaveTextContent('true')
    expect(screen.getByTestId('error')).toHaveTextContent('UnknownError')
  })
})
