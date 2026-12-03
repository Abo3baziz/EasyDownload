import { realpath } from 'node:fs/promises'
import { dirname, isAbsolute, join, parse, resolve, sep } from 'node:path'
import { AppError } from '../utils/errors'
import { isPathWithin } from '../services/filesystem/file-manager'

export interface PathGuard {
  /** Validate a write target against the current download directory only. */
  assertWithinDownloadDirectory(path: string): Promise<string>
  /** Validate a read/action path against the current and historical roots. */
  assertAllowedPath(path: string): Promise<string>
}

export interface PathGuardDeps {
  /** The currently configured download directory (main-owned). */
  getDownloadDirectory: () => Promise<string>
  /** Other main-owned directories that may still contain historical files. */
  getAllowedRoots?: () => Promise<string[]>
}

export function createPathGuard(deps: PathGuardDeps): PathGuard {
  async function assertWithinDownloadDirectory(path: string): Promise<string> {
    return assertPath(path, [await deps.getDownloadDirectory()])
  }

  async function assertAllowedPath(path: string): Promise<string> {
    const roots = new Set<string>([await deps.getDownloadDirectory()])
    try {
      for (const root of (await deps.getAllowedRoots?.()) ?? []) {
        roots.add(root)
      }
    } catch (err) {
      console.error('[pathGuard] Failed to collect historical roots.', err)
    }
    return assertPath(path, [...roots])
  }

  return { assertWithinDownloadDirectory, assertAllowedPath }
}

async function assertPath(path: string, roots: string[]): Promise<string> {
  if (!path || !isAbsolute(path)) {
    throw reject(path)
  }

  let candidate: string
  try {
    candidate = await canonicalize(path)
  } catch {
    throw reject(path)
  }

  for (const root of roots) {
    if (!root || !isAbsolute(root)) {
      continue
    }
    let canonicalRoot: string
    try {
      canonicalRoot = await realpath(resolve(root))
    } catch (err) {
      if (!isMissingPathError(err)) {
        continue
      }
      // A missing root cannot contain existing files; allow the lexically
      // resolved target so a deleted/renamed download folder still works.
      canonicalRoot = resolve(root)
      if (isPathWithin(canonicalRoot, resolve(path))) {
        return candidate
      }
      continue
    }
    if (isPathWithin(canonicalRoot, candidate)) {
      return candidate
    }
  }

  throw reject(path)
}

/**
 * Resolves symlinks component by component without collapsing `..` before the
 * symlink is resolved. The non-existent tail is appended lexically and then
 * re-canonicalized if it exists.
 */
async function canonicalize(path: string): Promise<string> {
  const { root } = parse(path)
  if (!root) {
    return resolve(path)
  }

  const separatorPattern = sep === '\\' ? /[\\/]+/ : /\//g
  const parts = path
    .slice(root.length)
    .split(separatorPattern)
    .filter((part) => part !== '' && part !== '.')

  // Windows strips trailing dots/spaces in shell/path aliases, which can turn
  // `link.` into `link` and bypass the symlink check. Check every component
  // (including the non-existent tail) before resolving anything.
  if (sep === '\\' && parts.some((part) => part !== '..' && /[. ]$/.test(part))) {
    throw new Error('Windows path component ends with a dot or space.')
  }

  let current = root
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]!
    if (part === '..') {
      current = dirname(current)
      continue
    }

    const candidate = join(current, part)
    let resolvedComponent: string | undefined
    try {
      resolvedComponent = await realpath(candidate)
    } catch (err) {
      if (!isMissingPathError(err)) {
        throw err
      }
    }

    if (resolvedComponent) {
      current = resolvedComponent
      continue
    }

    let unresolved = candidate
    for (const rest of parts.slice(index + 1)) {
      if (rest === '..') {
        unresolved = dirname(unresolved)
      } else if (rest !== '.') {
        unresolved = join(unresolved, rest)
      }
    }
    try {
      return await realpath(unresolved)
    } catch (err) {
      if (!isMissingPathError(err)) {
        throw err
      }
      return unresolved
    }
  }

  return current
}

function isMissingPathError(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | undefined)?.code === 'ENOENT'
}

function reject(path: string): AppError {
  return new AppError('FilesystemError', 'Access to the requested path is not allowed.', path)
}
