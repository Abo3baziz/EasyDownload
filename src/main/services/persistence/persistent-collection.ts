export interface PersistentStore<T> {
  load(): Promise<T[]>
  save(items: T[]): Promise<void>
}

export interface PersistSnapshot<T> {
  records: T[]
  /** Runs after the records are written; skipped when the write fails. */
  afterSave?: () => void | Promise<void>
}

export interface PersistentCollectionOptions<T> {
  store?: PersistentStore<T>
  /** Prefix for load and save failure logs, such as "conversionHistory". */
  label: string
  /** Merges persisted records into the manager's in-memory collection. */
  applyLoaded(records: T[]): void | Promise<void>
  /** Produces the records to write; runs inside the serialized write chain. */
  prepareSave(): PersistSnapshot<T> | Promise<PersistSnapshot<T>>
}

export interface PersistentCollection<T> {
  ensureLoaded(): Promise<void>
  persist(): Promise<boolean>
  hasLoadFailed(): boolean
  runExclusive<R>(task: () => Promise<R>): Promise<R>
}

/**
 * Owns the lifecycle shared by JSON-backed collections: lazy loading once,
 * serialized writes, and a single failure policy.
 *
 * Load failures are logged, remembered for `hasLoadFailed`, and otherwise
 * swallowed so the in-memory collection keeps working. Save failures are
 * logged and reported as `false` so callers can roll back their mutation.
 * Without a store nothing is loaded or written and every save succeeds.
 */
export function createPersistentCollection<T>(
  options: PersistentCollectionOptions<T>
): PersistentCollection<T> {
  const store = options.store
  let loaded = false
  let loadFailed = false
  let loading: Promise<void> | undefined
  let persistChain: Promise<void> = Promise.resolve()
  let mutationChain: Promise<unknown> = Promise.resolve()

  function ensureLoaded(): Promise<void> {
    if (!store || loaded) {
      return Promise.resolve()
    }
    if (!loading) {
      loading = store
        .load()
        .then((records) => options.applyLoaded(records))
        .catch((err) => {
          loadFailed = true
          console.error(`[${options.label}] Failed to load persisted records.`, err)
        })
        .finally(() => {
          loaded = true
        })
    }
    return loading
  }

  function persist(): Promise<boolean> {
    if (!store) {
      return Promise.resolve(true)
    }
    const write = persistChain.then(async () => {
      const snapshot = await options.prepareSave()
      await store.save(snapshot.records)
      await snapshot.afterSave?.()
    })
    persistChain = write.then(
      () => undefined,
      () => undefined
    )
    return write.then(
      () => true,
      (err) => {
        console.error(`[${options.label}] Failed to save persisted records.`, err)
        return false
      }
    )
  }

  function runExclusive<R>(task: () => Promise<R>): Promise<R> {
    const run = mutationChain.then(task, task)
    mutationChain = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  return {
    ensureLoaded,
    persist,
    hasLoadFailed: () => loadFailed,
    runExclusive
  }
}
