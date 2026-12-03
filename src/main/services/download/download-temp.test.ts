import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDownloadTempLocations, tempDirectoryName } from './download-temp'

let base: string

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'ed-download-temp-'))
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('createDownloadTempLocations', () => {
  it('creates and removes a directory per download', async () => {
    const locations = createDownloadTempLocations(join(base, 'jobs'))
    const path = await locations.prepare('dl-1')

    expect(path).toBe(join(base, 'jobs', tempDirectoryName('dl-1')))
    await expect(readdir(path)).resolves.toEqual([])

    await locations.remove('dl-1')
    await expect(readdir(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('prunes only directories that are no longer referenced', async () => {
    const root = join(base, 'jobs')
    const kept = tempDirectoryName('kept')
    const stale = tempDirectoryName('stale')
    await mkdir(join(root, kept), { recursive: true })
    await mkdir(join(root, stale), { recursive: true })
    await writeFile(join(root, stale, 'fragment.part'), 'partial')
    const locations = createDownloadTempLocations(root)

    await locations.prune(['kept'])

    await expect(readdir(root)).resolves.toEqual([kept])
  })

  it('keeps unsanitized ids inside the temp root', async () => {
    const root = join(base, 'jobs')
    const locations = createDownloadTempLocations(root)

    const path = await locations.prepare('..\\..\\escape')
    const inside = relative(root, path)

    expect(inside !== '' && !inside.startsWith('..') && !isAbsolute(inside)).toBe(true)
    await expect(readdir(root)).resolves.toHaveLength(1)
  })

  it('never resolves an empty or corrupt id to the temp root itself', async () => {
    const root = join(base, 'jobs')
    const locations = createDownloadTempLocations(root)

    const empty = await locations.prepare('')
    const corrupt = await locations.prepare('a?b')

    expect(empty).not.toBe(root)
    expect(corrupt).not.toBe(root)
    expect(empty).not.toBe(corrupt)
    await expect(readdir(root)).resolves.toHaveLength(2)
  })

  it('ignores a missing temp root when pruning', async () => {
    const locations = createDownloadTempLocations(join(base, 'missing'))

    await expect(locations.prune([])).resolves.toBeUndefined()
  })
})
