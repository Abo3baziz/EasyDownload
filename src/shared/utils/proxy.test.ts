import { describe, expect, it } from 'vitest'
import type { ProxySettings } from '../types/settings'
import {
  formatProxyUrl,
  isValidProxyUrl,
  proxySettingsError,
  redactProxyCredentials,
  toProxyConfig
} from './proxy'

function proxy(overrides: Partial<ProxySettings> = {}): ProxySettings {
  return {
    enabled: true,
    url: 'http://127.0.0.1:8080',
    username: '',
    password: '',
    ...overrides
  }
}

describe('isValidProxyUrl', () => {
  it.each([
    'http://127.0.0.1:8080',
    'https://proxy.example.com:443',
    'socks4://proxy.example.com:1080',
    'socks4a://proxy.example.com:1080',
    'socks5://proxy.example.com:1080',
    'socks5h://proxy.example.com:1080'
  ])('accepts %s', (value) => {
    expect(isValidProxyUrl(value)).toBe(true)
  })

  it.each([
    '',
    'not a url',
    'file:///C:/proxy',
    'ftp://proxy.example.com:21',
    'http://',
    'http://user:secret@proxy.example.com:8080',
    'http://proxy.example.com:8080/path',
    'http://proxy.example.com:8080?query=1'
  ])('rejects %s', (value) => {
    expect(isValidProxyUrl(value)).toBe(false)
  })
})

describe('proxySettingsError', () => {
  it('allows an empty URL while the proxy is disabled', () => {
    expect(proxySettingsError(proxy({ enabled: false, url: '' }))).toBeUndefined()
  })

  it('ignores a stale URL while the proxy is disabled', () => {
    expect(proxySettingsError(proxy({ enabled: false, url: 'not a url' }))).toBeUndefined()
  })

  it('requires a URL when the proxy is enabled', () => {
    expect(proxySettingsError(proxy({ url: '  ' }))).toMatch(/proxy URL is required/i)
  })

  it('reports an unsupported scheme without echoing the value', () => {
    const message = proxySettingsError(proxy({ url: 'file:///C:/secret' }))
    expect(message).toMatch(/http, https, socks4/i)
    expect(message).not.toContain('secret')
  })

  it('rejects credentials embedded in the URL', () => {
    expect(proxySettingsError(proxy({ url: 'http://user:secret@host:8080' }))).toMatch(
      /username and password fields/i
    )
  })

  it('requires a username when a password is set', () => {
    expect(proxySettingsError(proxy({ password: 'secret' }))).toMatch(/username/i)
  })
})

describe('toProxyConfig', () => {
  it('returns undefined while the proxy is disabled', () => {
    expect(toProxyConfig(proxy({ enabled: false }))).toBeUndefined()
  })

  it('returns undefined for an invalid persisted URL', () => {
    expect(toProxyConfig(proxy({ url: 'file:///C:/proxy' }))).toBeUndefined()
  })

  it('trims the URL and username and keeps the password verbatim', () => {
    expect(
      toProxyConfig(
        proxy({ url: ' http://proxy.example.com:8080 ', username: ' user ', password: ' p@ss ' })
      )
    ).toEqual({
      url: 'http://proxy.example.com:8080',
      username: 'user',
      password: ' p@ss '
    })
  })
})

describe('formatProxyUrl', () => {
  it('returns the normalized proxy URL without credentials', () => {
    expect(formatProxyUrl({ url: 'http://127.0.0.1:8080' })).toBe(
      'http://127.0.0.1:8080/'
    )
  })

  it('embeds and percent-encodes authentication', () => {
    expect(
      formatProxyUrl({
        url: 'http://proxy.example.com:8080',
        username: 'user@name',
        password: 'p@ss word'
      })
    ).toBe('http://user%40name:p%40ss%20word@proxy.example.com:8080/')
  })

  it('returns undefined for an invalid URL', () => {
    expect(formatProxyUrl({ url: 'file:///C:/proxy' })).toBeUndefined()
  })
})

describe('redactProxyCredentials', () => {
  it('removes userinfo from URL-like text', () => {
    expect(
      redactProxyCredentials(
        'ERROR: unable to connect to http://user:secret@proxy.example.com:8080'
      )
    ).toBe('ERROR: unable to connect to http://[redacted]@proxy.example.com:8080')
  })

  it('leaves text without credentials unchanged', () => {
    expect(redactProxyCredentials('ERROR: connection refused')).toBe(
      'ERROR: connection refused'
    )
  })
})
