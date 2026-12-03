import { existsSync } from 'node:fs'
import { access, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDownloadManager } from '../../src/main/services/download/download-manager'
import {
  createDownloadTempLocations,
  tempDirectoryName
} from '../../src/main/services/download/download-temp'
import { ProcessManager } from '../../src/main/services/process/process-manager'
import type { HistoryManager } from '../../src/main/services/history/history-manager'
import { createYtDlpService } from '../../src/main/services/ytdlp/ytdlp-service'

const YT_DLP = join(
  process.cwd(),
  'resources',
  'bin',
  process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
)
const describeWithYtDlp = existsSync(YT_DLP) ? describe : describe.skip

describeWithYtDlp('download temp isolation with bundled yt-dlp', () => {
  let base: string
  let output: string
  let server: Server | undefined

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'ed-temp-isolation-'))
    output = join(base, 'output')
    await mkdir(output, { recursive: true })
  })

  afterEach(async () => {
    if (server) {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server!.close(() => resolve()))
      server = undefined
    }
    await rm(base, { recursive: true, force: true })
  })

  it(
    'cleans the job temp directory after a successful download',
    async () => {
      server = await createFastServer()
      const address = server.address()
      if (!address || typeof address === 'string') {
        throw new Error('Expected a TCP server address.')
      }
      const url = `http://127.0.0.1:${address.port}/clip.mp4`
      const tempRoot = join(base, 'temp')
      const jobTemp = join(tempRoot, tempDirectoryName('dl-2'))
      const manager = createDownloadManager({
        ytDlp: createYtDlpService({ processes: new ProcessManager(), ytDlpCommand: YT_DLP }),
        history: {
          load: async () => [],
          save: async () => undefined
        } as HistoryManager,
        tempLocations: createDownloadTempLocations(tempRoot),
        generateId: () => 'dl-2',
        getConcurrencyLimit: () => 1
      })

      await manager.create({ url, formatId: 'best', directory: output })
      await manager.start('dl-2')
      await waitFor(async () => (await manager.get('dl-2')).status === 'completed')
      await waitFor(async () => !(await exists(jobTemp)))

      const files = await listFiles(output)
      expect(files).toHaveLength(1)
      expect(files[0]).toMatch(/\.mp4$/)
    },
    60_000
  )

  it(
    'cancels without leaving yt-dlp artifacts in the download directory',
    async () => {
      server = await createSlowServer()
      const address = server.address()
      if (!address || typeof address === 'string') {
        throw new Error('Expected a TCP server address.')
      }
      const url = `http://127.0.0.1:${address.port}/clip.mp4`
      const tempRoot = join(base, 'temp')
      const jobTemp = join(tempRoot, tempDirectoryName('dl-1'))
      const manager = createDownloadManager({
        ytDlp: createYtDlpService({ processes: new ProcessManager(), ytDlpCommand: YT_DLP }),
        history: {
          load: async () => [],
          save: async () => undefined
        } as HistoryManager,
        tempLocations: createDownloadTempLocations(tempRoot),
        generateId: () => 'dl-1',
        getConcurrencyLimit: () => 1
      })

      await manager.create({ url, formatId: 'best', directory: output })
      await manager.start('dl-1')
      await waitFor(async () => {
        const download = await manager.get('dl-1')
        if (download.status === 'failed') {
          throw new Error(`download failed: ${download.error?.message ?? 'unknown'}`)
        }
        return (await listFiles(jobTemp)).length > 0
      })

      await manager.cancel('dl-1')
      await waitFor(async () => (await manager.get('dl-1')).status === 'cancelled')
      await waitFor(async () => !(await exists(jobTemp)))

      expect(await listFiles(output)).toEqual([])
    },
    60_000
  )
})

async function createFastServer(): Promise<Server> {
  const body = Buffer.alloc(64 * 1024, 1)
  const server = createServer((request, response) => {
    response.writeHead(200, {
      'content-type': 'video/mp4',
      'content-length': String(body.length)
    })
    response.end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  return server
}

async function createSlowServer(): Promise<Server> {
  const chunk = Buffer.alloc(16 * 1024, 1)
  const chunkCount = 400
  const server = createServer((request, response) => {
    response.writeHead(200, {
      'content-type': 'video/mp4',
      'content-length': String(chunk.length * chunkCount)
    })
    let sent = 0
    const timer = setInterval(() => {
      if (sent >= chunkCount) {
        clearInterval(timer)
        response.end()
        return
      }
      sent += 1
      response.write(chunk)
    }, 20)
    request.on('close', () => clearInterval(timer))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  return server
}

async function listFiles(directory: string): Promise<string[]> {
  try {
    return await readdir(directory, { recursive: true })
  } catch {
    return []
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function waitFor(check: () => Promise<boolean>, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await check()) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Timed out waiting for download state.')
}
