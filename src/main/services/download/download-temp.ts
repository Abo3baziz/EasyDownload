import { createHash } from 'node:crypto'
import type { Dirent } from 'node:fs'
import { mkdir, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

export interface DownloadTempLocations {
  prepare(id: string): Promise<string>
  remove(id: string): Promise<void>
  prune(keepIds: Iterable<string>): Promise<void>
}

/**
 * Owns one temporary directory per download so yt-dlp's partial, fragment,
 * and intermediate merge files never land in the user's download directory.
 */
export function createDownloadTempLocations(baseDir: string): DownloadTempLocations {
  const known = new Map<string, string>()

  function pathFor(id: string): string {
    return join(baseDir, tempDirectoryName(id))
  }

  return {
    async prepare(id: string): Promise<string> {
      const path = pathFor(id)
      await mkdir(path, { recursive: true })
      known.set(id, path)
      return path
    },

    async remove(id: string): Promise<void> {
      const path = known.get(id) ?? pathFor(id)
      known.delete(id)
      await rm(path, { recursive: true, force: true })
    },

    async prune(keepIds: Iterable<string>): Promise<void> {
      const keep = new Set([...keepIds].map(tempDirectoryName))
      let entries: Dirent[]
      try {
        entries = await readdir(baseDir, { withFileTypes: true })
      } catch {
        return
      }
      const stale = entries
        .filter((entry) => entry.isDirectory() && !keep.has(entry.name))
        .map((entry) => rm(join(baseDir, entry.name), { recursive: true, force: true }))
      await Promise.allSettled(stale)
    }
  }
}

function safeSegment(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, '_')
}

/**
 * Returns the on-disk directory name for a job id. The readable prefix helps
 * debugging; the digest keeps distinct ids from colliding after sanitization
 * and guarantees an empty or corrupt id can never resolve to the temp root.
 */
export function tempDirectoryName(id: string): string {
  const readable = safeSegment(id) || 'job'
  const digest = createHash('sha1').update(id).digest('hex').slice(0, 8)
  return `${readable}-${digest}`
}
