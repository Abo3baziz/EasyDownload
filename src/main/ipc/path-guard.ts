import { realpath } from 'node:fs/promises'
import { dirname, isAbsolute, resolve } from 'node:path'
import { AppError } from '../utils/errors'
import { isPathWithin } from '../services/filesystem/file-manager'

export interface PathGuard {
  assertAllowedPath(path: string): Promise<void>
}

export interface PathGuardDeps {
  /** The currently configured download directory (main-owned). */
  getDownloadDirectory: () => Promise<string>
  /** Other main-owned directories that may still contain historical files. */
  getAllowedRoots?: () => Promise<string[]>
}

export function createPathGuard(deps: PathGuardDeps): PathGuard {
  async function assertAllowedPath(path: string): Promise<void> {
    if (!path || !isAbsolute(path)) {
      throw reject(path)
    }

    const roots = new Set<string>([await deps.getDownloadDirectory()])
    for (const root of (await deps.getAllowedRoots?.()) ?? []) {
      roots.add(root)
    }

    const candidate = resolve(path)

    // Resolve symlinks for the existing part of the path so a link inside a
    // trusted root cannot be used to reach a path outside it. Download targets
    // may not exist yet, so use their nearest existing ancestor.
    const realCandidate = await realpathNearestExisting(candidate)
    if (realCandidate) {
      for (const root of roots) {
        const realRoot = await realpath(resolve(root)).catch(() => resolve(root))
        if (isPathWithin(realRoot, realCandidate)) {
          return
        }
      }
      throw reject(path)
    }

    // Nothing on the path exists yet; validate lexically against the roots.
    for (const root of roots) {
      if (isPathWithin(resolve(root), candidate)) {
        return
      }
    }

    throw reject(path)
  }

  return { assertAllowedPath }
}

async function realpathNearestExisting(path: string): Promise<string | undefined> {
  let current = path
  while (true) {
    try {
      return await realpath(current)
    } catch {
      const parent = dirname(current)
      if (parent === current) {
        return undefined
      }
      current = parent
    }
  }
}

function reject(path: string): AppError {
  return new AppError('FilesystemError', 'Access to the requested path is not allowed.', path)
}
