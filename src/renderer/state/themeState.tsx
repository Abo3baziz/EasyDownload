import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { ThemePreference } from '../../shared/types/settings'
import { useMediaDownloader } from '../hooks/useMediaDownloader'

interface ThemeContextValue {
  preference: ThemePreference
  applyPreference: (preference: ThemePreference) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

/**
 * Applies the persisted theme preference to the document. `system` is also the
 * pre-paint default, so a matching OS preference does not flash a light frame
 * while settings load.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const api = useMediaDownloader()
  const [preference, setPreference] = useState<ThemePreference>('system')

  const applyPreference = useCallback((next: ThemePreference) => {
    setPreference(next)
    document.documentElement.dataset['theme'] = next
  }, [])

  useEffect(() => {
    applyPreference('system')
    let cancelled = false
    void api
      .getSettings()
      .then((result) => {
        if (!cancelled && result.ok) {
          applyPreference(result.data.theme)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [api, applyPreference])

  return (
    <ThemeContext.Provider value={{ preference, applyPreference }}>
      {children}
    </ThemeContext.Provider>
  )
}

/** Optional so isolated pages can render without the provider (tests, previews). */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext) ?? { preference: 'system', applyPreference: () => undefined }
}
