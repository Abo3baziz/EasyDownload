import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isAllowedRendererNavigation } from './navigation'

const rendererDirectory = join('C:\\Apps', 'EasyDownload', 'renderer')

describe('isAllowedRendererNavigation', () => {
  it('allows the dev server origin and its paths', () => {
    const policy = { devServerUrl: 'http://localhost:5173', rendererDirectory }

    expect(isAllowedRendererNavigation('http://localhost:5173/', policy)).toBe(true)
    expect(isAllowedRendererNavigation('http://localhost:5173/index.html', policy)).toBe(true)
    expect(isAllowedRendererNavigation('http://localhost:5174/', policy)).toBe(false)
    expect(isAllowedRendererNavigation('https://example.com/', policy)).toBe(false)
  })

  it('allows only files under the packaged renderer directory', () => {
    const policy = { rendererDirectory }
    const index = pathToFileURL(join(rendererDirectory, 'index.html')).href
    const asset = pathToFileURL(join(rendererDirectory, 'assets', 'app.js')).href
    const outside = pathToFileURL(join('C:\\Windows', 'System32', 'cmd.exe')).href

    expect(isAllowedRendererNavigation(index, policy)).toBe(true)
    expect(isAllowedRendererNavigation(asset, policy)).toBe(true)
    expect(isAllowedRendererNavigation(outside, policy)).toBe(false)
    expect(isAllowedRendererNavigation('https://example.com/', policy)).toBe(false)
  })

  it('rejects malformed and non-file targets', () => {
    const policy = { rendererDirectory }

    expect(isAllowedRendererNavigation('not a url', policy)).toBe(false)
    expect(isAllowedRendererNavigation('javascript:alert(1)', policy)).toBe(false)
    expect(isAllowedRendererNavigation('file:///etc/passwd', policy)).toBe(false)
  })
})
