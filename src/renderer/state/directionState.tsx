import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { DirectionPreference } from '../../shared/types/settings'
import { useMediaDownloader } from '../hooks/useMediaDownloader'
import { resolveDirection } from '../utils/locale'
import type { ResolvedDirection } from '../utils/locale'

interface DirectionContextValue {
  preference: DirectionPreference
  resolved: ResolvedDirection
  applyPreference: (preference: DirectionPreference) => void
}

const DirectionContext = createContext<DirectionContextValue | null>(null)

/**
 * Applies the persisted layout direction to the document root. `system` is the
 * default and resolves against the operating system language; the interface
 * language itself stays English, so `lang` is left unchanged.
 */
export function DirectionProvider({ children }: { children: ReactNode }) {
  const api = useMediaDownloader()
  const [preference, setPreference] = useState<DirectionPreference>('system')
  const [resolved, setResolved] = useState<ResolvedDirection>(() => resolveDirection('system'))

  const applyPreference = useCallback((next: DirectionPreference) => {
    const nextDirection = resolveDirection(next)
    setPreference(next)
    setResolved(nextDirection)
    document.documentElement.dir = nextDirection
  }, [])

  useEffect(() => {
    applyPreference('system')
    let cancelled = false
    void api
      .getSettings()
      .then((result) => {
        if (!cancelled && result.ok) {
          applyPreference(result.data.direction)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [api, applyPreference])

  return (
    <DirectionContext.Provider value={{ preference, resolved, applyPreference }}>
      {children}
    </DirectionContext.Provider>
  )
}

/** Optional so isolated pages can render without the provider (tests, previews). */
export function useDirection(): DirectionContextValue {
  return (
    useContext(DirectionContext) ?? {
      preference: 'system',
      resolved: resolveDirection('system'),
      applyPreference: () => undefined
    }
  )
}
