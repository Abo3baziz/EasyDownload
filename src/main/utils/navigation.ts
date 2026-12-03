import { sep } from 'node:path'
import { pathToFileURL } from 'node:url'

export interface NavigationPolicy {
  devServerUrl?: string
  rendererDirectory: string
}

/**
 * Only the app's own renderer (the dev server origin or a file under the
 * packaged renderer directory) may be loaded in the main window. Anything else
 * is a navigation attempt and must be blocked.
 */
export function isAllowedRendererNavigation(
  targetUrl: string,
  policy: NavigationPolicy
): boolean {
  let target: URL
  try {
    target = new URL(targetUrl)
  } catch {
    return false
  }

  if (policy.devServerUrl) {
    try {
      const devServer = new URL(policy.devServerUrl)
      const isHttp = (protocol: string): boolean =>
        protocol === 'http:' || protocol === 'https:'
      if (!isHttp(devServer.protocol) || !isHttp(target.protocol)) {
        return false
      }
      return target.origin === devServer.origin
    } catch {
      return false
    }
  }

  if (target.protocol !== 'file:') {
    return false
  }
  if (/%2f|%5c|%00/i.test(target.pathname)) {
    return false
  }

  const directory = policy.rendererDirectory.endsWith(sep)
    ? policy.rendererDirectory
    : `${policy.rendererDirectory}${sep}`
  const rendererRoot = pathToFileURL(directory).href
  return target.href.startsWith(rendererRoot)
}
