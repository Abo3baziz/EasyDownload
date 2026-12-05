import type { ProxySettings } from '../types/settings'

const PROXY_PROTOCOLS = new Set([
  'http:',
  'https:',
  'socks4:',
  'socks4a:',
  'socks5:',
  'socks5h:'
])

const PROXY_URL_FORMAT_MESSAGE =
  'Enter a proxy URL using http, https, socks4, socks4a, socks5, or socks5h.'
const PROXY_CREDENTIALS_MESSAGE =
  'Do not put credentials in the proxy URL. Use the username and password fields instead.'

/** Resolved proxy details passed to the yt-dlp argument builder. */
export interface ProxyConfig {
  url: string
  username?: string
  password?: string
}

export function parseProxyUrl(value: string): URL | undefined {
  const trimmed = value.trim()
  if (trimmed === '') {
    return undefined
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return undefined
  }
  if (!PROXY_PROTOCOLS.has(parsed.protocol) || parsed.hostname === '') {
    return undefined
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return undefined
  }
  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    return undefined
  }
  if (parsed.search !== '' || parsed.hash !== '') {
    return undefined
  }
  return parsed
}

export function isValidProxyUrl(value: string): boolean {
  return parseProxyUrl(value) !== undefined
}

export type ProxyValidationError = 'required' | 'format' | 'credentials' | 'username'

export function proxySettingsErrorCode(
  proxy: ProxySettings
): ProxyValidationError | undefined {
  if (!proxy.enabled) {
    return undefined
  }
  const url = proxy.url.trim()
  if (url === '') {
    return 'required'
  }
  if (parseProxyUrl(url) === undefined) {
    return hasUrlCredentials(url) ? 'credentials' : 'format'
  }
  if (proxy.username.trim() === '' && proxy.password !== '') {
    return 'username'
  }
  return undefined
}

export function proxySettingsError(proxy: ProxySettings): string | undefined {
  switch (proxySettingsErrorCode(proxy)) {
    case 'required':
      return 'A proxy URL is required when the proxy is enabled.'
    case 'credentials':
      return PROXY_CREDENTIALS_MESSAGE
    case 'format':
      return PROXY_URL_FORMAT_MESSAGE
    case 'username':
      return 'Enter a proxy username when a password is set.'
    default:
      return undefined
  }
}

function hasUrlCredentials(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.username !== '' || parsed.password !== ''
  } catch {
    return false
  }
}

export function toProxyConfig(proxy: ProxySettings | undefined): ProxyConfig | undefined {
  if (!proxy?.enabled) {
    return undefined
  }
  const url = proxy.url.trim()
  if (!isValidProxyUrl(url)) {
    return undefined
  }
  const username = proxy.username.trim()
  return {
    url,
    username: username === '' ? undefined : username,
    password: proxy.password === '' ? undefined : proxy.password
  }
}

/**
 * Formats a proxy URL for yt-dlp, embedding optional authentication. The result
 * is passed as a single argument and must never be logged.
 */
export function formatProxyUrl(proxy: ProxyConfig): string | undefined {
  const parsed = parseProxyUrl(proxy.url)
  if (!parsed) {
    return undefined
  }
  if (proxy.username) {
    parsed.username = proxy.username
    parsed.password = proxy.password ?? ''
  }
  return parsed.toString()
}

/** Removes URL userinfo so proxy credentials cannot leak through error text. */
export function redactProxyCredentials(value: string): string {
  return value.replace(/\b([a-z][a-z0-9+.-]*:\/\/)([^/\s@]+)@/gi, '$1[redacted]@')
}
