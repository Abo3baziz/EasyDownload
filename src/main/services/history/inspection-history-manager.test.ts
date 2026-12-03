import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HistoryEntry } from '../../../shared/types/history'
import { createJsonStore } from './json-store'
import { createInspectionHistoryManager } from './inspection-history-manager'

const DAY_MS = 24 * 60 * 60 * 1000

async function flushMicrotasks(): Promise<void> {
  for (let index = 0; index < 20; index += 1) {
    await Promise.resolve()
  }
}

describe('createInspectionHistoryManager', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'inspection-history-test-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  function createManager(overrides: { now?: () => number; generateId?: () => string } = {}) {
    return createInspectionHistoryManager({
      history: createJsonStore({ dir, fileName: 'inspection-history.json' }),
      generateId: () => 'entry-1',
      ...overrides
    })
  }

  function createSequentialId(): () => string {
    let counter = 0
    return () => `entry-${++counter}`
  }

  it('returns an empty list when no history exists', async () => {
    const history = createManager()

    await expect(history.list()).resolves.toEqual([])
  })

  it('persists a new entry and loads it back after recreation', async () => {
    const history = createManager({ now: () => 1234 })

    const entry = await history.add({ url: 'https://example.com/video', thumbnail: 'https://example.com/t.jpg' })

    expect(entry).toMatchObject({
      id: 'entry-1',
      url: 'https://example.com/video',
      thumbnail: 'https://example.com/t.jpg',
      operation: 'INSPECTED',
      createdAt: 1234
    })

    const reloaded = createManager({ now: () => 1235 })
    await expect(reloaded.list()).resolves.toEqual([entry])
  })

  it('stores the absolute createdAt timestamp in the JSON file', async () => {
    const history = createManager({ now: () => 1234 })

    await history.add({ url: 'https://example.com/video' })

    const raw = await readFile(join(dir, 'inspection-history.json'), 'utf8')
    expect(raw).toContain('"createdAt": 1234')
  })

  it('emits an update event for each added entry', async () => {
    const history = createManager()
    const listener = vi.fn()
    history.onUpdate(listener)

    await history.add({ url: 'https://example.com/video' })

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://example.com/video', operation: 'INSPECTED' })
    )
  })

  it('does not add or emit an entry when persistence fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await mkdir(join(dir, 'inspection-history.json'))
    const history = createManager()
    const listener = vi.fn()
    history.onUpdate(listener)

    const entry = await history.add({ url: 'https://example.com/video' })

    expect(entry).toBeNull()
    expect(listener).not.toHaveBeenCalled()
    await expect(history.list()).resolves.toEqual([])
    errorSpy.mockRestore()
  })

  it('keeps a single entry when the same URL is inspected again and refreshes it', async () => {
    let timestamp = 1000
    const history = createManager({
      now: () => timestamp,
      generateId: () => 'entry-1'
    })
    const listener = vi.fn()
    history.onUpdate(listener)

    const first = await history.add({
      url: 'https://example.com/video',
      thumbnail: 'https://example.com/t1.jpg'
    })
    timestamp = 2000
    const second = await history.add({
      url: 'https://example.com/video',
      thumbnail: 'https://example.com/t2.jpg'
    })

    expect(second?.id).toBe(first?.id)
    expect(second).toMatchObject({
      id: 'entry-1',
      url: 'https://example.com/video',
      thumbnail: 'https://example.com/t2.jpg',
      createdAt: 2000
    })
    expect(listener).toHaveBeenCalledTimes(2)
    expect(listener).toHaveBeenLastCalledWith(second)
    await expect(history.list()).resolves.toEqual([second])

    const reloaded = createManager({ now: () => 2001, generateId: () => 'entry-1' })
    await expect(reloaded.list()).resolves.toEqual([second])
  })

  it('treats URLs that differ only in host case as the same URL', async () => {
    const history = createManager()

    await history.add({ url: 'https://EXAMPLE.com/video' })
    await history.add({ url: 'https://example.com/video' })

    await expect(history.list()).resolves.toHaveLength(1)
  })

  it('keeps only the newest record per URL when loading legacy duplicates', async () => {
    const newerCreatedAt = Date.now() - 10 * DAY_MS
    const store = createJsonStore<HistoryEntry>({ dir, fileName: 'inspection-history.json' })
    await store.save([
      {
        id: 'old',
        url: 'https://example.com/video',
        operation: 'INSPECTED',
        createdAt: newerCreatedAt - 10 * DAY_MS
      },
      {
        id: 'new',
        url: 'https://example.com/video',
        operation: 'INSPECTED',
        createdAt: newerCreatedAt
      }
    ])

    const history = createManager()

    await expect(history.list()).resolves.toEqual([
      {
        id: 'new',
        url: 'https://example.com/video',
        operation: 'INSPECTED',
        createdAt: newerCreatedAt
      }
    ])
    await expect(store.load()).resolves.toEqual([
      {
        id: 'new',
        url: 'https://example.com/video',
        operation: 'INSPECTED',
        createdAt: newerCreatedAt
      }
    ])
  })

  it('keeps the previous entry when refreshing an existing URL fails to persist', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const history = createManager()
    const first = await history.add({ url: 'https://example.com/video' })
    const listener = vi.fn()
    history.onUpdate(listener)
    await rm(join(dir, 'inspection-history.json'))
    await mkdir(join(dir, 'inspection-history.json'))

    const second = await history.add({ url: 'https://example.com/video' })

    expect(second).toBeNull()
    expect(listener).not.toHaveBeenCalled()
    await expect(history.list()).resolves.toEqual([first])
    errorSpy.mockRestore()
  })

  it('removes entries older than 30 days when a new entry is added', async () => {
    let timestamp = 1_000_000
    const history = createManager({ now: () => timestamp, generateId: createSequentialId() })
    const old = await history.add({ url: 'https://example.com/old' })
    timestamp += 31 * DAY_MS
    const fresh = await history.add({ url: 'https://example.com/fresh' })

    expect(old?.createdAt).toBe(1_000_000)
    await expect(history.list()).resolves.toEqual([fresh])

    const reloaded = createManager({ now: () => timestamp, generateId: createSequentialId() })
    await expect(reloaded.list()).resolves.toEqual([fresh])
  })

  it('keeps entries that are within the 30-day retention window', async () => {
    let timestamp = 1_000_000
    const history = createManager({ now: () => timestamp, generateId: createSequentialId() })
    await history.add({ url: 'https://example.com/older' })
    timestamp += 29 * DAY_MS
    await history.add({ url: 'https://example.com/newer' })

    await expect(history.list()).resolves.toHaveLength(2)
  })

  it('keeps an entry that is exactly 30 days old', async () => {
    let timestamp = 1_000_000
    const history = createManager({ now: () => timestamp, generateId: createSequentialId() })
    await history.add({ url: 'https://example.com/edge' })
    timestamp += 30 * DAY_MS
    await history.add({ url: 'https://example.com/next' })

    await expect(history.list()).resolves.toHaveLength(2)
  })

  it('prunes expired entries when the history is loaded', async () => {
    const recentCreatedAt = 1_000_000 + 29 * DAY_MS
    const store = createJsonStore<HistoryEntry>({ dir, fileName: 'inspection-history.json' })
    await store.save([
      {
        id: 'expired',
        url: 'https://example.com/expired',
        operation: 'INSPECTED',
        createdAt: 1_000_000
      },
      {
        id: 'recent',
        url: 'https://example.com/recent',
        operation: 'INSPECTED',
        createdAt: recentCreatedAt
      }
    ])
    const nowTimestamp = 1_000_000 + 31 * DAY_MS

    const history = createManager({ now: () => nowTimestamp })
    await expect(history.list()).resolves.toEqual([
      {
        id: 'recent',
        url: 'https://example.com/recent',
        operation: 'INSPECTED',
        createdAt: recentCreatedAt
      }
    ])

    const reloaded = createManager({ now: () => nowTimestamp })
    await expect(reloaded.list()).resolves.toEqual([
      {
        id: 'recent',
        url: 'https://example.com/recent',
        operation: 'INSPECTED',
        createdAt: recentCreatedAt
      }
    ])
  })

  it('emits delete events for pruned entries', async () => {
    let timestamp = 1_000_000
    const history = createManager({ now: () => timestamp, generateId: createSequentialId() })
    const old = await history.add({ url: 'https://example.com/old' })
    const listener = vi.fn()
    history.onDelete(listener)
    timestamp += 31 * DAY_MS

    await history.add({ url: 'https://example.com/fresh' })

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(old)
  })

  it('serializes concurrent adds so the final save contains both entries', async () => {
    const saves: HistoryEntry[][] = []
    const resolvers: Array<() => void> = []
    const store = {
      load: async () => [],
      save: (items: HistoryEntry[]) =>
        new Promise<void>((resolve) => {
          saves.push([...items])
          resolvers.push(resolve)
        })
    }
    let sequence = 0
    const history = createInspectionHistoryManager({
      history: store,
      generateId: () => `entry-${++sequence}`
    })

    const first = history.add({ url: 'https://example.com/first' })
    const second = history.add({ url: 'https://example.com/second' })
    await flushMicrotasks()

    expect(saves).toHaveLength(1)
    resolvers[0]!()
    await flushMicrotasks()
    expect(saves).toHaveLength(2)
    resolvers[1]!()

    await expect(Promise.all([first, second])).resolves.toEqual([
      expect.objectContaining({ id: 'entry-1' }),
      expect.objectContaining({ id: 'entry-2' })
    ])
    expect(saves[1]!.map((entry) => entry.id)).toEqual(['entry-1', 'entry-2'])
  })

  it('rolls back a failed add before a queued add takes its snapshot', async () => {
    const saves: HistoryEntry[][] = []
    const attempts: Array<{ resolve: () => void; reject: (error: Error) => void }> = []
    const store = {
      load: async () => [],
      save: (items: HistoryEntry[]) => {
        saves.push([...items])
        return new Promise<void>((resolve, reject) => {
          attempts.push({ resolve, reject })
        })
      }
    }
    let sequence = 0
    const history = createInspectionHistoryManager({
      history: store,
      generateId: () => `entry-${++sequence}`
    })

    const first = history.add({ url: 'https://example.com/first' })
    const second = history.add({ url: 'https://example.com/second' })
    await flushMicrotasks()
    expect(attempts).toHaveLength(1)

    attempts[0]!.reject(new Error('first save failed'))
    await flushMicrotasks()
    expect(attempts).toHaveLength(2)
    attempts[1]!.resolve()

    await expect(first).resolves.toBeNull()
    await expect(second).resolves.toMatchObject({ id: 'entry-2' })
    expect(saves[1]!.map((entry) => entry.url)).toEqual(['https://example.com/second'])
  })

  it('restores a failed delete before a queued add takes its snapshot', async () => {
    const firstEntry: HistoryEntry = {
      id: 'a',
      url: 'https://example.com/a',
      operation: 'INSPECTED',
      createdAt: Date.now()
    }
    const secondEntry: HistoryEntry = {
      id: 'b',
      url: 'https://example.com/b',
      operation: 'INSPECTED',
      createdAt: Date.now()
    }
    const saves: HistoryEntry[][] = []
    const attempts: Array<{ resolve: () => void; reject: (error: Error) => void }> = []
    const store = {
      load: async () => [firstEntry, secondEntry],
      save: (items: HistoryEntry[]) => {
        saves.push([...items])
        return new Promise<void>((resolve, reject) => {
          attempts.push({ resolve, reject })
        })
      }
    }
    const history = createInspectionHistoryManager({
      history: store,
      generateId: () => 'c'
    })

    const removal = history.remove('a')
    const addition = history.add({ url: 'https://example.com/c' })
    await flushMicrotasks()
    expect(attempts).toHaveLength(1)

    attempts[0]!.reject(new Error('delete save failed'))
    await flushMicrotasks()
    expect(attempts).toHaveLength(2)
    attempts[1]!.resolve()

    await expect(removal).resolves.toBe(false)
    await expect(addition).resolves.toMatchObject({ id: 'c' })
    expect(saves[1]!.map((entry) => entry.id).sort()).toEqual(['a', 'b', 'c'])
  })

  it('removes an entry and persists the deletion', async () => {
    const history = createManager({ now: () => 1234, generateId: createSequentialId() })
    const keep = await history.add({ url: 'https://example.com/keep' })
    const gone = await history.add({ url: 'https://example.com/gone' })

    const removed = await history.remove(gone!.id)

    expect(removed).toBe(true)
    await expect(history.list()).resolves.toEqual([keep])

    const reloaded = createManager({ now: () => 1235, generateId: createSequentialId() })
    await expect(reloaded.list()).resolves.toEqual([keep])
  })

  it('returns false when removing an unknown id', async () => {
    const history = createManager()
    await history.add({ url: 'https://example.com/video' })

    await expect(history.remove('missing')).resolves.toBe(false)
    await expect(history.list()).resolves.toHaveLength(1)
  })

  it('emits a delete event for the removed entry', async () => {
    const history = createManager()
    const added = await history.add({ url: 'https://example.com/video' })
    const listener = vi.fn()
    history.onDelete(listener)

    await history.remove(added!.id)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(added)
  })

  it('does not remove the entry when persistence fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const history = createManager({ generateId: createSequentialId() })
    const entry = await history.add({ url: 'https://example.com/video' })
    await history.add({ url: 'https://example.com/other' })
    const listener = vi.fn()
    history.onDelete(listener)
    await rm(join(dir, 'inspection-history.json'))
    await mkdir(join(dir, 'inspection-history.json'))

    const removed = await history.remove(entry!.id)

    expect(removed).toBe(false)
    expect(listener).not.toHaveBeenCalled()
    await expect(history.list()).resolves.toHaveLength(2)
    errorSpy.mockRestore()
  })
})
