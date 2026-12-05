import { describe, expect, it, vi } from 'vitest'
import type { Download } from '../../../shared/types/download'
import type { DownloadMediaHandle } from '../ytdlp/ytdlp-service'
import { createJobRegistry } from './job-registry'

function download(overrides: Partial<Download> = {}): Download {
  return {
    id: 'dl-1',
    url: 'https://example.com/watch?v=1',
    status: 'queued',
    progress: {},
    createdAt: 10,
    updatedAt: 10,
    ...overrides
  }
}

describe('createJobRegistry', () => {
  it('stores jobs and updates them with the registry clock', () => {
    const registry = createJobRegistry({ now: () => 42 })
    const record = download()
    registry.set(record)

    expect(registry.get('dl-1')).toBe(record)
    expect(registry.has('dl-1')).toBe(true)

    const updated = registry.update('dl-1', { status: 'downloading', title: 'Example' })

    expect(updated).toMatchObject({
      id: 'dl-1',
      status: 'downloading',
      title: 'Example',
      createdAt: 10,
      updatedAt: 42
    })
    expect(registry.get('dl-1')).toEqual(updated)
    expect(() => registry.update('missing', { status: 'failed' })).toThrow(
      'The download was not found.'
    )
    expect(() => registry.getOrThrow('missing')).toThrow('The download was not found.')
  })

  it('keeps per-job configuration, media state, and handles separate', () => {
    const registry = createJobRegistry()
    const handle: DownloadMediaHandle = {
      result: Promise.resolve({ exitCode: 0, stdout: '', stderr: '', cancelled: false }),
      cancel: vi.fn()
    }
    registry.set(download({ id: 'a' }))
    registry.set(download({ id: 'b' }))

    registry.setConfig('a', { url: 'https://example.com/a', directory: 'D:\\Downloads' })
    registry.setMediaOptions('a', { url: 'https://example.com/a', formatId: '18', directory: 'D:\\' })
    registry.setMediaMetadata('a', { id: 'media-a', title: 'A', extension: 'mp4' })
    registry.setHandle('a', handle)

    expect(registry.getConfig('b')).toBeUndefined()
    expect(registry.getMediaOptions('b')).toBeUndefined()
    expect(registry.getMediaMetadata('a')).toEqual({
      id: 'media-a',
      title: 'A',
      extension: 'mp4'
    })
    expect(registry.getHandle('a')).toBe(handle)

    registry.forget('a')

    expect(registry.has('a')).toBe(false)
    expect(registry.getConfig('a')).toBeUndefined()
    expect(registry.getMediaOptions('a')).toBeUndefined()
    expect(registry.getMediaMetadata('a')).toBeUndefined()
    expect(registry.getHandle('a')).toBeUndefined()
    expect(registry.has('b')).toBe(true)
  })

  it('tracks pause, cancel, and shutdown requests per job', () => {
    const registry = createJobRegistry()

    registry.requestPause('a')
    registry.requestCancel('a')
    registry.requestShutdown('a')

    expect(registry.isPauseRequested('a')).toBe(true)
    expect(registry.isCancelRequested('a')).toBe(true)
    expect(registry.isShutdownRequested('a')).toBe(true)
    expect(registry.isPauseRequested('b')).toBe(false)
    expect(registry.isCancelRequested('b')).toBe(false)
    expect(registry.isShutdownRequested('b')).toBe(false)

    registry.clearPause('a')
    registry.clearCancel('a')

    expect(registry.isPauseRequested('a')).toBe(false)
    expect(registry.isCancelRequested('a')).toBe(false)
    expect(registry.isShutdownRequested('a')).toBe(true)
  })

  it('tracks transient attempts and clears their retry timers', () => {
    vi.useFakeTimers()
    try {
      const registry = createJobRegistry()
      const timer = setTimeout(() => undefined, 1_000)

      expect(registry.getTransientAttempts('a')).toBe(0)
      registry.setTransientAttempts('a', 2)
      registry.setTransientAttempts('b', 1)
      registry.setRetryTimer('a', timer)
      expect(registry.getTransientAttempts('a')).toBe(2)
      expect(registry.getRetryTimer('a')).toBe(timer)

      registry.clearTransientAttempts('a')
      expect(registry.getTransientAttempts('a')).toBe(0)
      expect(registry.getTransientAttempts('b')).toBe(1)

      registry.clearRetryTimers()
      expect(registry.getRetryTimer('a')).toBeUndefined()
      expect(vi.getTimerCount()).toBe(0)

      registry.setTransientAttempts('a', 1)
      registry.setTransientAttempts('b', 3)
      registry.clearTransientAttempts()
      expect(registry.getTransientAttempts('a')).toBe(0)
      expect(registry.getTransientAttempts('b')).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
