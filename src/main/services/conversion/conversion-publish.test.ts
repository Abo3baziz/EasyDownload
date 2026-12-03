import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defaultTempPath, publishWithoutOverwrite } from './conversion-manager'

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'ed-conversion-publish-'))
  try {
    await run(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

describe('publishWithoutOverwrite', () => {
  it('publishes the source and removes the temp file', async () => {
    await withTempDir(async (dir) => {
      const from = join(dir, 'attempt.mp4')
      const to = join(dir, 'video.mp4')
      await writeFile(from, 'converted', 'utf8')

      await publishWithoutOverwrite(from, to)

      await expect(readFile(to, 'utf8')).resolves.toBe('converted')
      await expect(stat(from)).rejects.toMatchObject({ code: 'ENOENT' })
    })
  })

  it('never overwrites an existing destination', async () => {
    await withTempDir(async (dir) => {
      const from = join(dir, 'attempt.mp4')
      const to = join(dir, 'video.mp4')
      await writeFile(from, 'new', 'utf8')
      await writeFile(to, 'existing', 'utf8')

      await expect(publishWithoutOverwrite(from, to)).rejects.toMatchObject({
        code: 'FilesystemError'
      })
      await expect(readFile(to, 'utf8')).resolves.toBe('existing')
      await expect(readFile(from, 'utf8')).resolves.toBe('new')
    })
  })

  it('uses a short unique temp name with the expected extension', () => {
    const temp = defaultTempPath(join('C:\\Downloads', 'Example [abc].mp4'))
    expect(temp).toMatch(/\.ed-[0-9a-f-]+\.mp4$/)
    expect(temp).not.toContain('Example')
    expect(defaultTempPath(join('C:\\Downloads', 'Example [abc].mp4'))).not.toBe(temp)
  })
})
