import { describe, expect, it, vi } from 'vitest'
import { createQueueScheduler } from './queue-scheduler'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function flush(): Promise<void> {
  for (let index = 0; index < 8; index += 1) {
    await Promise.resolve()
  }
}

interface ExecutionHarness {
  scheduler: ReturnType<typeof createQueueScheduler>
  started: string[]
  completion(id: string): ReturnType<typeof deferred<void>>
}

function createHarness(
  options: {
    getConcurrencyLimit?: () => number | Promise<number>
    getPlaylistId?: (id: string) => string | undefined
  } = {}
): ExecutionHarness {
  const started: string[] = []
  const completions = new Map<string, ReturnType<typeof deferred<void>>>()
  const scheduler = createQueueScheduler({
    ...options,
    execute: (id) => {
      started.push(id)
      const completion = deferred<void>()
      completions.set(id, completion)
      return completion.promise
    }
  })
  return {
    scheduler,
    started,
    completion(id) {
      const completion = completions.get(id)
      if (!completion) {
        throw new Error(`Execution "${id}" has not started.`)
      }
      return completion
    }
  }
}

describe('createQueueScheduler', () => {
  it('starts jobs in queue order up to the concurrency limit', async () => {
    const { scheduler, started, completion } = createHarness({
      getConcurrencyLimit: () => 2
    })
    scheduler.enqueue('a')
    scheduler.enqueue('b')
    scheduler.enqueue('c')
    scheduler.schedule()
    await flush()

    expect(started).toEqual(['a', 'b'])
    expect(scheduler.activeCount()).toBe(2)

    completion('a').resolve()
    await flush()

    expect(started).toEqual(['a', 'b', 'c'])
    expect(scheduler.activeCount()).toBe(2)

    completion('b').resolve()
    completion('c').resolve()
    await flush()
    expect(scheduler.activeCount()).toBe(0)
  })

  it.each(['completed', 'cancelled', 'paused', 'failed'])(
    'releases the slot when an execution is %s',
    async (outcome) => {
      const { scheduler, started, completion } = createHarness({
        getConcurrencyLimit: () => 1
      })
      scheduler.enqueue('a')
      scheduler.enqueue('b')
      scheduler.schedule()
      await flush()
      expect(started).toEqual(['a'])

      // The scheduler only sees executions settling. Pause and cancel are
      // manager states, so those executions resolve like a completed one.
      if (outcome === 'failed') {
        completion('a').reject(new Error('download failed'))
      } else {
        completion('a').resolve()
      }
      await flush()

      expect(scheduler.isActive('a')).toBe(false)
      expect(started).toEqual(['a', 'b'])
    }
  )

  it('runs one playlist entry at a time while other playlists continue', async () => {
    const playlistIds = new Map<string, string | undefined>([
      ['p1-a', 'playlist-1'],
      ['p1-b', 'playlist-1'],
      ['p2-a', 'playlist-2']
    ])
    const { scheduler, started, completion } = createHarness({
      getConcurrencyLimit: () => 3,
      getPlaylistId: (id) => playlistIds.get(id)
    })
    scheduler.enqueue('p1-a')
    scheduler.enqueue('p1-b')
    scheduler.enqueue('p2-a')
    scheduler.schedule()
    await flush()

    expect(started).toEqual(['p1-a', 'p2-a'])

    completion('p1-a').resolve()
    await flush()
    expect(started).toEqual(['p1-a', 'p2-a', 'p1-b'])

    completion('p1-b').resolve()
    completion('p2-a').resolve()
    await flush()
    expect(scheduler.activeCount()).toBe(0)
  })

  it('ignores a stale slot release from an earlier execution', async () => {
    const { scheduler, started, completion } = createHarness({
      getConcurrencyLimit: () => 1
    })
    scheduler.enqueue('a')
    scheduler.schedule()
    await flush()

    const firstGeneration = scheduler.getGeneration('a')
    expect(firstGeneration).toBeDefined()
    expect(scheduler.releaseSlot('a', firstGeneration! - 1)).toBe(false)
    expect(scheduler.isActive('a')).toBe(true)
    const firstCompletion = completion('a')

    // Simulate a retried attempt taking the slot before the old execution
    // finalizer runs.
    expect(scheduler.releaseSlot('a', firstGeneration!)).toBe(true)
    scheduler.enqueue('a')
    scheduler.schedule()
    await flush()
    expect(started).toEqual(['a', 'a'])
    const secondGeneration = scheduler.getGeneration('a')
    const secondCompletion = completion('a')
    expect(secondGeneration).not.toBe(firstGeneration)

    firstCompletion.resolve()
    await flush()

    expect(scheduler.isActive('a')).toBe(true)
    expect(scheduler.getGeneration('a')).toBe(secondGeneration)
    expect(scheduler.getExecution('a')).toBeDefined()

    secondCompletion.resolve()
    await flush()
    expect(scheduler.isActive('a')).toBe(false)
  })

  it('applies a changed concurrency limit on the next scheduler pass', async () => {
    let limit = 1
    const { scheduler, started, completion } = createHarness({
      getConcurrencyLimit: () => limit
    })
    scheduler.enqueue('a')
    scheduler.enqueue('b')
    scheduler.schedule()
    await flush()
    expect(started).toEqual(['a'])

    limit = 2
    scheduler.schedule()
    await flush()
    expect(started).toEqual(['a', 'b'])

    completion('a').resolve()
    completion('b').resolve()
    await flush()
    expect(scheduler.activeCount()).toBe(0)
  })

  it('starts newly enqueued work after the scheduler goes idle', async () => {
    const { scheduler, started, completion } = createHarness()
    scheduler.enqueue('a')
    scheduler.schedule()
    await flush()
    completion('a').resolve()
    await flush()
    expect(scheduler.activeCount()).toBe(0)

    scheduler.enqueue('b')
    scheduler.schedule()
    await flush()
    expect(started).toEqual(['a', 'b'])
    completion('b').resolve()
    await flush()
  })

  it('does not enqueue the same id twice and removes queued ids in place', async () => {
    const { scheduler, started } = createHarness()
    scheduler.enqueue('a')
    scheduler.enqueue('a')
    expect(scheduler.isQueued('a')).toBe(true)

    scheduler.enqueue('b')
    expect(scheduler.dequeue('a')).toBe(0)
    expect(scheduler.isQueued('a')).toBe(false)

    scheduler.schedule()
    await flush()
    expect(started).toEqual(['b'])
  })

  it('waits for every active execution to settle', async () => {
    const { scheduler, completion } = createHarness({
      getConcurrencyLimit: () => 2
    })
    scheduler.enqueue('a')
    scheduler.enqueue('b')
    scheduler.schedule()
    await flush()

    let settled = false
    const waiting = scheduler.waitForAll().then(() => {
      settled = true
    })
    await flush()
    expect(settled).toBe(false)

    completion('a').resolve()
    completion('b').reject(new Error('failed'))
    await waiting
    expect(settled).toBe(true)
    expect(scheduler.activeCount()).toBe(0)
  })
})
