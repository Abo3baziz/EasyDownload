import { describe, expect, it, vi } from 'vitest'
import type { Download } from '../../shared/types/download'
import { deleteDownloadWithLinkedConversions } from './download-deletion'

function completedDownload(overrides: Partial<Download> = {}): Download {
  return {
    id: 'dl-1',
    url: 'https://example.com/watch?v=1',
    status: 'completed',
    progress: {},
    destination: 'D:\\Downloads\\video.mp4',
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

describe('deleteDownloadWithLinkedConversions', () => {
  it('removes the download before linked conversion metadata', async () => {
    const download = completedDownload()
    const calls: string[] = []
    const downloads = {
      get: vi.fn().mockResolvedValue(download),
      remove: vi.fn(async () => {
        calls.push('remove')
        return download
      })
    }
    const conversions = {
      hasActiveForInput: vi.fn().mockResolvedValue(false),
      removeForInput: vi.fn(async () => {
        calls.push('conversions')
        return []
      })
    }

    await expect(
      deleteDownloadWithLinkedConversions('dl-1', downloads, conversions)
    ).resolves.toBe(true)

    expect(calls).toEqual(['remove', 'conversions'])
    expect(conversions.removeForInput).toHaveBeenCalledWith(download.destination)
  })

  it('does not touch conversions when the download removal fails', async () => {
    const download = completedDownload()
    const downloads = {
      get: vi.fn().mockResolvedValue(download),
      remove: vi.fn().mockRejectedValue(new Error('history write failed'))
    }
    const conversions = {
      hasActiveForInput: vi.fn().mockResolvedValue(false),
      removeForInput: vi.fn()
    }

    await expect(
      deleteDownloadWithLinkedConversions('dl-1', downloads, conversions)
    ).rejects.toThrow('history write failed')

    expect(conversions.removeForInput).not.toHaveBeenCalled()
  })

  it('does not remove the download while a linked conversion is active', async () => {
    const download = completedDownload()
    const downloads = {
      get: vi.fn().mockResolvedValue(download),
      remove: vi.fn()
    }
    const conversions = {
      hasActiveForInput: vi.fn().mockResolvedValue(true),
      removeForInput: vi.fn()
    }

    await expect(
      deleteDownloadWithLinkedConversions('dl-1', downloads, conversions)
    ).rejects.toMatchObject({ code: 'ProcessingError' })

    expect(downloads.remove).not.toHaveBeenCalled()
    expect(conversions.removeForInput).not.toHaveBeenCalled()
  })

  it('keeps the download deletion successful when conversion cleanup fails', async () => {
    const download = completedDownload()
    const downloads = {
      get: vi.fn().mockResolvedValue(download),
      remove: vi.fn().mockResolvedValue(download)
    }
    const conversions = {
      hasActiveForInput: vi.fn().mockResolvedValue(false),
      removeForInput: vi.fn().mockRejectedValue(new Error('metadata write failed'))
    }
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await expect(
      deleteDownloadWithLinkedConversions('dl-1', downloads, conversions)
    ).resolves.toBe(true)

    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('does not remove conversions for terminal records without a destination', async () => {
    const download = completedDownload({ status: 'failed', destination: undefined })
    const downloads = {
      get: vi.fn().mockResolvedValue(download),
      remove: vi.fn().mockResolvedValue(download)
    }
    const conversions = {
      hasActiveForInput: vi.fn().mockResolvedValue(false),
      removeForInput: vi.fn()
    }

    await expect(
      deleteDownloadWithLinkedConversions('dl-1', downloads, conversions)
    ).resolves.toBe(true)

    expect(conversions.removeForInput).not.toHaveBeenCalled()
  })
})
