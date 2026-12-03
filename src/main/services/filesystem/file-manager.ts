import { existsSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { AppError } from '../../utils/errors'

export interface FileManager {
  selectDirectory(): Promise<string | null>
  resolveDirectory(path: string, options?: { allowMissing?: boolean }): Promise<string>
  openFile(path: string): Promise<void>
  openDirectory(path: string): Promise<void>
  openFileLocation(path: string): Promise<void>
  isPathInside(parent: string, child: string): boolean
}

export interface FileManagerDeps {
  selectDirectory: () => Promise<string | null>
  openPath: (path: string) => Promise<string>
  showItemInFolder: (path: string) => void
  exists?: (path: string) => boolean
}

export function isPathWithin(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return !rel.startsWith('..') && !isAbsolute(rel)
}

function isMissingPathError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | undefined)?.code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

async function nearestExistingDirectory(path: string): Promise<string | undefined> {
  let current = dirname(path)
  while (true) {
    const info = await stat(current).catch(() => undefined)
    if (info) {
      return info.isDirectory() ? current : undefined
    }
    const parent = dirname(current)
    if (parent === current) {
      return undefined
    }
    current = parent
  }
}

export function createFileManager(deps: FileManagerDeps): FileManager {
  function isPathInside(parent: string, child: string): boolean {
    const rel = relative(resolve(parent), resolve(child))
    return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
  }

  async function resolveDirectory(
    path: string,
    options: { allowMissing?: boolean } = {}
  ): Promise<string> {
    if (!path || !isAbsolute(path)) {
      throw new AppError('FilesystemError', 'The selected directory is not an absolute path.')
    }
    let resolved: string
    try {
      resolved = await realpath(path)
    } catch (err) {
      if (options.allowMissing && (err as NodeJS.ErrnoException).code === 'ENOENT') {
        const ancestor = await nearestExistingDirectory(path)
        if (ancestor) {
          return resolve(path)
        }
      }
      throw new AppError(
        'FilesystemError',
        'The selected directory does not exist.',
        err instanceof Error ? err.message : undefined
      )
    }
    const info = await stat(resolved).catch(() => undefined)
    if (!info?.isDirectory()) {
      throw new AppError('FilesystemError', 'The selected path is not a directory.')
    }
    return resolved
  }

  async function openPath(path: string): Promise<void> {
    const error = await deps.openPath(path)
    if (error !== '') {
      throw new AppError('FilesystemError', 'Failed to open the requested location.', error)
    }
  }

  async function openFileLocation(path: string): Promise<void> {
    if (!path) {
      throw new AppError('FilesystemError', 'The file location is not available.')
    }
    const exists = deps.exists ?? existsSync
    if (!exists(path)) {
      throw new AppError('FilesystemError', 'The file no longer exists.')
    }
    deps.showItemInFolder(path)
  }

  return {
    selectDirectory: deps.selectDirectory,
    resolveDirectory,
    openFile: (path: string) => openPath(path),
    openDirectory: (path: string) => openPath(path),
    openFileLocation,
    isPathInside
  }
}
