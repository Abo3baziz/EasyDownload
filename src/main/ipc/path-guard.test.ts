import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPathGuard } from './path-guard'

let base: string
let downloadDirectory: string
let oldDownloadDirectory: string

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'ed-path-guard-'))
  downloadDirectory = join(base, 'downloads')
  oldDownloadDirectory = join(base, 'old-downloads')
  await mkdir(downloadDirectory, { recursive: true })
  await mkdir(oldDownloadDirectory, { recursive: true })
})

afterAll(async () => {
  await rm(base, { recursive: true, force: true })
})

function createGuard(additionalRoots: string[] = []) {
  return createPathGuard({
    getDownloadDirectory: async () => downloadDirectory,
    getAllowedRoots: async () => additionalRoots
  })
}

describe('createPathGuard', () => {
  it('allows the download directory itself', async () => {
    const guard = createGuard()

    await expect(guard.assertAllowedPath(downloadDirectory)).resolves.toBeUndefined()
  })

  it('allows paths inside the download directory', async () => {
    const guard = createGuard()

    await expect(
      guard.assertAllowedPath(join(downloadDirectory, 'video.mp4'))
    ).resolves.toBeUndefined()
    await expect(
      guard.assertAllowedPath(join(downloadDirectory, 'nested', 'audio.mp3'))
    ).resolves.toBeUndefined()
  })

  it('allows traversal segments that stay inside the directory', async () => {
    const guard = createGuard()

    await expect(
      guard.assertAllowedPath(join(downloadDirectory, 'sub', '..', 'video.mp4'))
    ).resolves.toBeUndefined()
  })

  it('allows historical roots recorded by the main process', async () => {
    const guard = createGuard([oldDownloadDirectory])

    await expect(
      guard.assertAllowedPath(join(oldDownloadDirectory, 'video.mp4'))
    ).resolves.toBeUndefined()
    await expect(guard.assertAllowedPath(oldDownloadDirectory)).resolves.toBeUndefined()
  })

  it.each([
    ['parent directory', () => base],
    ['sibling directory', () => join(base, 'other', 'video.mp4')],
    ['absolute outside path', () => resolve(base, '..', 'secrets.txt')],
    ['traversal escape', () => join(downloadDirectory, '..', 'secrets.txt')],
    ['relative path', () => join('media', 'downloads', 'video.mp4')]
  ])('rejects %s', async (_label, makePath) => {
    const guard = createGuard()
    const path = makePath()

    await expect(guard.assertAllowedPath(path)).rejects.toMatchObject({
      code: 'FilesystemError',
      details: path
    })
  })
})
