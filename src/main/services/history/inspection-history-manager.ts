import { randomUUID } from 'node:crypto'
import { normalizeUrl } from '../../../shared/utils/url'
import type { HistoryEntry } from '../../../shared/types/history'
import { createPersistentCollection } from '../persistence/persistent-collection'
import type { JsonStore } from './json-store'

export const INSPECTION_HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export interface InspectionHistoryManager {
  list(): Promise<HistoryEntry[]>
  add(input: { url: string; thumbnail?: string }): Promise<HistoryEntry | null>
  remove(id: string): Promise<boolean>
  onUpdate(listener: (entry: HistoryEntry) => void): () => void
  onDelete(listener: (entry: HistoryEntry) => void): () => void
}

export interface InspectionHistoryManagerOptions {
  history?: JsonStore<HistoryEntry>
  now?: () => number
  generateId?: () => string
}

export function createInspectionHistoryManager(
  options: InspectionHistoryManagerOptions
): InspectionHistoryManager {
  const now = options.now ?? (() => Date.now())
  const generateId = options.generateId ?? (() => randomUUID())
  const entries = new Map<string, HistoryEntry>()
  const listeners = new Set<(entry: HistoryEntry) => void>()
  const deleteListeners = new Set<(entry: HistoryEntry) => void>()
  const collection = createPersistentCollection<HistoryEntry>({
    store: options.history,
    label: 'inspectionHistory',
    applyLoaded: async (records) => {
      const newestByUrl = new Map<string, HistoryEntry>()
      for (const record of records) {
        const key = normalizeUrl(record.url)
        const current = newestByUrl.get(key)
        if (!current || record.createdAt >= current.createdAt) {
          newestByUrl.set(key, record)
        }
      }
      for (const record of newestByUrl.values()) {
        if (!entries.has(record.id)) {
          entries.set(record.id, record)
        }
      }
      if (newestByUrl.size !== records.length) {
        await collection.persist()
      }
    },
    prepareSave: () => ({ records: [...entries.values()] })
  })

  function emit(entry: HistoryEntry): void {
    for (const listener of listeners) {
      listener(entry)
    }
  }

  function emitDelete(entry: HistoryEntry): void {
    for (const listener of deleteListeners) {
      listener(entry)
    }
  }

  function collectExpired(): HistoryEntry[] {
    const nowMs = now()
    const expired: HistoryEntry[] = []
    for (const entry of entries.values()) {
      if (nowMs - entry.createdAt > INSPECTION_HISTORY_RETENTION_MS) {
        expired.push(entry)
      }
    }
    return expired
  }

  async function pruneExpiredNow(): Promise<void> {
    const expired = collectExpired()
    if (expired.length === 0) {
      return
    }
    for (const entry of expired) {
      entries.delete(entry.id)
    }
    const saved = await collection.persist()
    if (!saved) {
      for (const entry of expired) {
        entries.set(entry.id, entry)
      }
      return
    }
    for (const entry of expired) {
      emitDelete(entry)
    }
  }

  return {
    async list(): Promise<HistoryEntry[]> {
      await collection.ensureLoaded()
      await collection.runExclusive(() => pruneExpiredNow())
      return [...entries.values()]
    },

    add(input: { url: string; thumbnail?: string }): Promise<HistoryEntry | null> {
      return collection.runExclusive(async () => {
        await collection.ensureLoaded()
        await pruneExpiredNow()
        const existing = [...entries.values()].find(
          (entry) => normalizeUrl(entry.url) === normalizeUrl(input.url)
        )
        if (existing) {
          const updated: HistoryEntry = {
            ...existing,
            url: input.url,
            thumbnail: input.thumbnail,
            createdAt: now()
          }
          entries.set(updated.id, updated)
          const saved = await collection.persist()
          if (!saved) {
            entries.set(existing.id, existing)
            return null
          }
          emit(updated)
          return updated
        }
        const entry: HistoryEntry = {
          id: generateId(),
          url: input.url,
          thumbnail: input.thumbnail,
          operation: 'INSPECTED',
          createdAt: now()
        }
        entries.set(entry.id, entry)
        const saved = await collection.persist()
        if (!saved) {
          entries.delete(entry.id)
          return null
        }
        emit(entry)
        return entry
      })
    },

    remove(id: string): Promise<boolean> {
      return collection.runExclusive(async () => {
        await collection.ensureLoaded()
        const entry = entries.get(id)
        if (!entry) {
          return false
        }
        entries.delete(id)
        const saved = await collection.persist()
        if (!saved) {
          entries.set(id, entry)
          return false
        }
        emitDelete(entry)
        return true
      })
    },

    onUpdate(listener: (entry: HistoryEntry) => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    onDelete(listener: (entry: HistoryEntry) => void): () => void {
      deleteListeners.add(listener)
      return () => {
        deleteListeners.delete(listener)
      }
    }
  }
}
