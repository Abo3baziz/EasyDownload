import { describe, expect, it, vi } from 'vitest'
import type { Download, DownloadOptions } from '../../../shared/types/download'
import { createAndStartDownload } from './create-and-start'

const OPTIONS: DownloadOptions = {
  url: 'https://example.com/watch?v=1',
  formatId: '137',
  directory: 'D:\\Downloads'
}

function created(overrides: Partial<Download> = {}): Download {
  return {
    id: 'dl-1',
    url: OPTIONS.url,
    formatId: OPTIONS.formatId,
    status: 'queued',
    progress: {},
    directory: OPTIONS.directory,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

describe('createAndStartDownload', () => {
  it('returns the started download', async () => {
    const started = created({ status: 'downloading' })
    const manager = {
      create: vi.fn().mockResolvedValue(created()),
      start: vi.fn().mockResolvedValue(started),
      cancel: vi.fn(),
      remove: vi.fn()
    }

    await expect(createAndStartDownload(manager, OPTIONS)).resolves.toBe(started)
    expect(manager.cancel).not.toHaveBeenCalled()
    expect(manager.remove).not.toHaveBeenCalled()
  })

  it('rolls back the created record when start fails', async () => {
    const failure = new Error('start failed')
    const manager = {
      create: vi.fn().mockResolvedValue(created()),
      start: vi.fn().mockRejectedValue(failure),
      cancel: vi.fn().mockResolvedValue(created({ status: 'cancelled' })),
      remove: vi.fn().mockResolvedValue(created({ status: 'cancelled' }))
    }

    await expect(createAndStartDownload(manager, OPTIONS)).rejects.toBe(failure)
    expect(manager.cancel).toHaveBeenCalledWith('dl-1')
    expect(manager.remove).toHaveBeenCalledWith('dl-1')
  })
})
