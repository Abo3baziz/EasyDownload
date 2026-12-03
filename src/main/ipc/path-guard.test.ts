import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPathGuard } from './path-guard'

let base: string
let downloadDirectory: string
let oldDownloadDirectory: string

beforeAll(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'ed-path-guard-')))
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
  it('allows the download directory itself and returns its canonical path', async () => {
    const guard = createGuard()

    await expect(guard.assertAllowedPath(downloadDirectory)).resolves.toBe(
      await realpath(downloadDirectory)
    )
  })

  it('allows paths inside the download directory', async () => {
    const guard = createGuard()
    const canonical = await realpath(downloadDirectory)

    await expect(guard.assertAllowedPath(join(downloadDirectory, 'video.mp4'))).resolves.toBe(
      join(canonical, 'video.mp4')
    )
    await expect(
      guard.assertAllowedPath(join(downloadDirectory, 'nested', 'audio.mp3'))
    ).resolves.toBe(join(canonical, 'nested', 'audio.mp3'))
  })

  it('allows traversal segments that stay inside the directory', async () => {
    const guard = createGuard()
    const canonical = await realpath(downloadDirectory)

    await expect(
      guard.assertAllowedPath(join(downloadDirectory, 'sub', '..', 'video.mp4'))
    ).resolves.toBe(join(canonical, 'video.mp4'))
  })

  it('allows historical roots for read/action paths only', async () => {
    const guard = createGuard([oldDownloadDirectory])
    const canonical = await realpath(oldDownloadDirectory)

    await expect(
      guard.assertAllowedPath(join(oldDownloadDirectory, 'video.mp4'))
    ).resolves.toBe(join(canonical, 'video.mp4'))
    await expect(guard.assertAllowedPath(oldDownloadDirectory)).resolves.toBe(canonical)
    await expect(
      guard.assertWithinDownloadDirectory(join(oldDownloadDirectory, 'video.mp4'))
    ).rejects.toMatchObject({ code: 'FilesystemError' })
  })

  it('allows a target under a currently missing download root', async () => {
    const missingRoot = join(base, 'missing-downloads')
    const guard = createPathGuard({ getDownloadDirectory: async () => missingRoot })

    await expect(guard.assertAllowedPath(join(missingRoot, 'video.mp4'))).resolves.toBe(
      resolve(missingRoot, 'video.mp4')
    )
  })

  it('rejects symlink escapes, including a symlink followed by traversal', async () => {
    const outside = join(base, 'outside')
    await mkdir(outside, { recursive: true })
    await writeFile(join(outside, 'secret.txt'), 'secret', 'utf8')
    const link = join(downloadDirectory, 'link')
    try {
      await symlink(outside, link, process.platform === 'win32' ? 'junction' : 'dir')
    } catch {
      return
    }
    const guard = createGuard()

    await expect(guard.assertAllowedPath(join(link, 'secret.txt'))).rejects.toMatchObject({
      code: 'FilesystemError'
    })
    await expect(
      guard.assertAllowedPath(`${link}${sep}..${sep}secret.txt`)
    ).rejects.toMatchObject({
      code: 'FilesystemError'
    })
    if (sep === '\\') {
      await expect(
        guard.assertAllowedPath(`${link}/../secret.txt`)
      ).rejects.toMatchObject({
        code: 'FilesystemError'
      })
      await expect(
        guard.assertAllowedPath(`${link}.${sep}secret.txt`)
      ).rejects.toMatchObject({
        code: 'FilesystemError'
      })
      await expect(
        guard.assertAllowedPath(`${link} ${sep}secret.txt`)
      ).rejects.toMatchObject({
        code: 'FilesystemError'
      })
      await expect(
        guard.assertAllowedPath(`${downloadDirectory}${sep}missing${sep}..${sep}link.${sep}secret.txt`)
      ).rejects.toMatchObject({
        code: 'FilesystemError'
      })
      await expect(
        guard.assertAllowedPath(`${downloadDirectory}${sep}missing${sep}..${sep}link ${sep}secret.txt`)
      ).rejects.toMatchObject({
        code: 'FilesystemError'
      })
    }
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
