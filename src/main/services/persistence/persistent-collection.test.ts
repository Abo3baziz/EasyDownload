import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPersistentCollection } from './persistent-collection'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function flushMicrotasks(): Promise<void> {
  for (let index = 0; index < 20; index += 1) {
    await Promise.resolve()
  }
}

describe('createPersistentCollection', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('loads records once and shares the pending load', async () => {
    const pending = deferred<number[]>()
    const load = vi.fn(() => pending.promise)
    const applied: number[][] = []
    const collection = createPersistentCollection<number>({
      store: { load, save: vi.fn() },
      label: 'test',
      applyLoaded: (records) => {
        applied.push(records)
      },
      prepareSave: () => ({ records: [] })
    })

    const first = collection.ensureLoaded()
    const second = collection.ensureLoaded()

    expect(load).toHaveBeenCalledTimes(1)
    expect(applied).toEqual([])

    pending.resolve([1, 2])
    await Promise.all([first, second])

    expect(applied).toEqual([[1, 2]])
    await collection.ensureLoaded()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('does not touch the store when none is configured', async () => {
    const applyLoaded = vi.fn()
    const prepareSave = vi.fn(() => ({ records: [1] }))
    const collection = createPersistentCollection<number>({
      label: 'test',
      applyLoaded,
      prepareSave
    })

    await expect(collection.ensureLoaded()).resolves.toBeUndefined()
    await expect(collection.persist()).resolves.toBe(true)

    expect(applyLoaded).not.toHaveBeenCalled()
    expect(prepareSave).not.toHaveBeenCalled()
    expect(collection.hasLoadFailed()).toBe(false)
  })

  it('logs a load failure, resolves, and remembers it', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const pending = deferred<number[]>()
    const load = vi.fn(() => pending.promise)
    const applyLoaded = vi.fn()
    const collection = createPersistentCollection<number>({
      store: { load, save: vi.fn() },
      label: 'test',
      applyLoaded,
      prepareSave: () => ({ records: [] })
    })

    const loading = collection.ensureLoaded()
    pending.reject(new Error('unreadable store'))

    await expect(loading).resolves.toBeUndefined()
    expect(collection.hasLoadFailed()).toBe(true)
    expect(applyLoaded).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledWith(
      '[test] Failed to load persisted records.',
      expect.any(Error)
    )

    await collection.ensureLoaded()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('serializes writes and snapshots records when each write starts', async () => {
    const records = [1]
    const saves: number[][] = []
    const attempts: Array<ReturnType<typeof deferred<void>>> = []
    const store = {
      load: async () => [],
      save: (items: number[]) => {
        saves.push([...items])
        const attempt = deferred<void>()
        attempts.push(attempt)
        return attempt.promise
      }
    }
    const collection = createPersistentCollection<number>({
      store,
      label: 'test',
      applyLoaded: () => undefined,
      prepareSave: () => ({ records: [...records] })
    })

    const first = collection.persist()
    await flushMicrotasks()
    expect(saves).toEqual([[1]])

    records.push(2)
    const second = collection.persist()
    await flushMicrotasks()
    expect(saves).toEqual([[1]])

    attempts[0]!.resolve()
    await flushMicrotasks()
    expect(saves).toEqual([
      [1],
      [1, 2]
    ])

    attempts[1]!.resolve()
    await expect(Promise.all([first, second])).resolves.toEqual([true, true])
  })

  it('reports a failed write, skips afterSave, and keeps later writes working', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const save = vi
      .fn<(items: number[]) => Promise<void>>()
      .mockRejectedValueOnce(new Error('write failed'))
      .mockResolvedValueOnce(undefined)
    const afterSave = vi.fn()
    const collection = createPersistentCollection<number>({
      store: { load: async () => [], save },
      label: 'test',
      applyLoaded: () => undefined,
      prepareSave: () => ({ records: [1], afterSave })
    })

    await expect(collection.persist()).resolves.toBe(false)
    expect(afterSave).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledWith(
      '[test] Failed to save persisted records.',
      expect.any(Error)
    )

    await expect(collection.persist()).resolves.toBe(true)
    expect(afterSave).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('runs mutations one at a time and recovers after a failure', async () => {
    const events: string[] = []
    const gate = deferred<void>()
    const collection = createPersistentCollection<number>({
      label: 'test',
      applyLoaded: () => undefined,
      prepareSave: () => ({ records: [] })
    })

    const first = collection.runExclusive(async () => {
      events.push('first:start')
      await gate.promise
      events.push('first:end')
    })
    const second = collection.runExclusive(async () => {
      events.push('second')
    })
    await flushMicrotasks()
    expect(events).toEqual(['first:start'])

    gate.resolve()
    await Promise.all([first, second])
    expect(events).toEqual(['first:start', 'first:end', 'second'])

    const failed = collection.runExclusive(async () => {
      throw new Error('boom')
    })
    const recovered = collection.runExclusive(async () => 'ok')

    await expect(failed).rejects.toThrow('boom')
    await expect(recovered).resolves.toBe('ok')
  })
})
