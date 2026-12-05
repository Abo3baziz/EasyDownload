export interface QueueSchedulerOptions {
  /** Reads the current global limit; defaults to 1 when absent or invalid. */
  getConcurrencyLimit?: () => number | Promise<number>
  /** Returns the playlist a job belongs to, for per-playlist serialization. */
  getPlaylistId?: (id: string) => string | undefined
  execute: (id: string) => Promise<void>
}

/**
 * Owns the pending queue, the active jobs occupying concurrency slots, and the
 * execution promises. Queue entries are started in order, one execution per
 * job at a time, and an execution releases its slot only when its generation is
 * still current; a stale finalizer cannot free a slot owned by a newer attempt.
 */
export interface QueueScheduler {
  enqueue(id: string): void
  enqueueAt(id: string, index: number): void
  dequeue(id: string): number
  isQueued(id: string): boolean
  schedule(): void
  isActive(id: string): boolean
  activeCount(): number
  getGeneration(id: string): number | undefined
  releaseSlot(id: string, generation: number): boolean
  getExecution(id: string): Promise<void> | undefined
  waitForAll(): Promise<void>
}

export function createQueueScheduler(options: QueueSchedulerOptions): QueueScheduler {
  const queue: string[] = []
  const activeIds = new Set<string>()
  const executionPromises = new Map<string, Promise<void>>()
  const generations = new Map<string, number>()
  let nextGeneration = 0
  let scheduleChain: Promise<void> = Promise.resolve()

  async function resolveConcurrencyLimit(): Promise<number> {
    if (!options.getConcurrencyLimit) {
      return 1
    }
    try {
      const limit = await options.getConcurrencyLimit()
      return Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 1
    } catch {
      return 1
    }
  }

  function canStartJob(id: string): boolean {
    const playlistId = options.getPlaylistId?.(id)
    if (!playlistId) {
      return true
    }
    for (const activeId of activeIds) {
      if (options.getPlaylistId?.(activeId) === playlistId) {
        return false
      }
    }
    return true
  }

  async function executeNext(): Promise<void> {
    const limit = await resolveConcurrencyLimit()
    while (queue.length > 0 && activeIds.size < limit) {
      const index = queue.findIndex((id) => !activeIds.has(id) && canStartJob(id))
      if (index === -1) {
        break
      }
      const id = queue.splice(index, 1)[0] as string
      activeIds.add(id)
      const generation = ++nextGeneration
      generations.set(id, generation)
      const execution = options.execute(id).catch(() => undefined)
      executionPromises.set(id, execution)
      void execution.finally(() => {
        scheduler.releaseSlot(id, generation)
        scheduler.schedule()
      })
    }
  }

  const scheduler: QueueScheduler = {
    enqueue(id) {
      if (!queue.includes(id)) {
        queue.push(id)
      }
    },

    enqueueAt(id, index) {
      if (queue.includes(id)) {
        return
      }
      const target = Math.max(0, Math.min(index, queue.length))
      queue.splice(target, 0, id)
    },

    dequeue(id) {
      const index = queue.indexOf(id)
      if (index >= 0) {
        queue.splice(index, 1)
      }
      return index
    },

    isQueued: (id) => queue.includes(id),

    schedule() {
      scheduleChain = scheduleChain.then(executeNext).catch(() => undefined)
    },

    isActive: (id) => activeIds.has(id),
    activeCount: () => activeIds.size,
    getGeneration: (id) => generations.get(id),

    releaseSlot(id, generation) {
      if (generations.get(id) !== generation) {
        return false
      }
      generations.delete(id)
      executionPromises.delete(id)
      activeIds.delete(id)
      return true
    },

    getExecution: (id) => executionPromises.get(id),

    async waitForAll() {
      await Promise.allSettled([...executionPromises.values()])
    }
  }

  return scheduler
}
