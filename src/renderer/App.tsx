import { useCallback, useEffect, useRef, useState } from 'react'
import type { SidebarSection } from './components/Sidebar'
import { Sidebar } from './components/Sidebar'
import { AppHeader } from './components/AppHeader'
import { NowPanel } from './components/NowPanel'
import { ToastProvider } from './components/ToastProvider'
import { DownloadsPage, type DownloadSection } from './pages/DownloadsPage'
import { HomePage } from './pages/HomePage'
import { HistoryPage } from './pages/HistoryPage'
import { SettingsPage } from './pages/SettingsPage'
import { HistoryStateProvider } from './state/historyState'
import { HomeStateProvider } from './state/homeState'
import { DownloadsStateProvider } from './state/downloadState'
import { ThemeProvider } from './state/themeState'
import { DirectionProvider } from './state/directionState'
import { useMediaDownloader } from './hooks/useMediaDownloader'

const DOWNLOAD_SECTIONS: DownloadSection[] = ['downloads', 'queue', 'completed', 'cancelled', 'failed']

function isDownloadSection(section: SidebarSection): section is DownloadSection {
  return DOWNLOAD_SECTIONS.includes(section as DownloadSection)
}

const SHORTCUT_SECTIONS: Record<string, SidebarSection> = {
  '1': 'home',
  '2': 'downloads',
  '3': 'queue',
  '4': 'history',
  '5': 'settings'
}

export default function App() {
  const [section, setSection] = useState<SidebarSection>('home')
  const api = useMediaDownloader()
  const contentRef = useRef<HTMLElement>(null)

  const focusUrl = useCallback(() => {
    setSection('home')
    window.requestAnimationFrame(() => {
      const input = document.getElementById('media-url')
      input?.focus()
      if (input instanceof HTMLInputElement) {
        input.select()
      }
    })
  }, [])

  const runCommand = useCallback(
    (command: string) => {
      switch (command) {
        case 'new-download':
          focusUrl()
          break
        case 'home':
          setSection('home')
          break
        case 'downloads':
          setSection('downloads')
          break
        case 'queue':
          setSection('queue')
          break
        case 'completed':
          setSection('completed')
          break
        case 'cancelled':
          setSection('cancelled')
          break
        case 'failed':
          setSection('failed')
          break
        case 'history':
          setSection('history')
          break
        case 'settings':
          setSection('settings')
          break
        case 'toggle-sidebar':
          window.dispatchEvent(new CustomEvent('app:toggle-sidebar'))
          break
      }
    },
    [focusUrl]
  )

  useEffect(() => {
    const unsubscribe = api.onAppCommand?.(runCommand)
    return () => unsubscribe?.()
  }, [api, runCommand])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'b') {
        event.preventDefault()
        runCommand('toggle-sidebar')
        return
      }
      if (key === 'n' || key === 'l') {
        event.preventDefault()
        runCommand('new-download')
        return
      }
      if (key === ',') {
        event.preventDefault()
        runCommand('settings')
        return
      }
      const target = SHORTCUT_SECTIONS[key]
      if (target) {
        event.preventDefault()
        runCommand(target)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [runCommand])

  useEffect(() => {
    const content = contentRef.current
    if (content && typeof content.scrollTo === 'function') {
      content.scrollTo({ top: 0 })
    }
  }, [section])

  useEffect(() => {
    const applyVisibility = () => {
      document.documentElement.dataset['visibility'] = document.hidden ? 'hidden' : 'visible'
    }
    applyVisibility()
    document.addEventListener('visibilitychange', applyVisibility)
    return () => document.removeEventListener('visibilitychange', applyVisibility)
  }, [])

  return (
    <HomeStateProvider>
      <HistoryStateProvider>
        <DownloadsStateProvider>
          <ThemeProvider>
            <DirectionProvider>
              <ToastProvider>
                <div className="app">
                  <AppHeader section={section} onOpenQueue={() => setSection('queue')} />
                  <div className="app-body">
                    <Sidebar section={section} onNavigate={setSection} />
                    <main ref={contentRef} className="app-content">
                      {section === 'home' && (
                        <HomePage onNavigateDownloads={() => setSection('downloads')} />
                      )}
                      {isDownloadSection(section) && <DownloadsPage section={section} />}
                      {section === 'history' && <HistoryPage onInspect={() => setSection('home')} />}
                      {section === 'settings' && <SettingsPage />}
                    </main>
                    <NowPanel
                      onOpenQueue={() => setSection('queue')}
                      onOpenHome={() => setSection('home')}
                    />
                  </div>
                </div>
              </ToastProvider>
            </DirectionProvider>
          </ThemeProvider>
        </DownloadsStateProvider>
      </HistoryStateProvider>
    </HomeStateProvider>
  )
}
