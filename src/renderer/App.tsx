import { useState } from 'react'
import { ConsoleStatusBar } from './components/ConsoleStatusBar'
import { Sidebar, type SidebarSection } from './components/Sidebar'
import { DownloadsPage, type DownloadSection } from './pages/DownloadsPage'
import { HomePage } from './pages/HomePage'
import { HistoryPage } from './pages/HistoryPage'
import { SettingsPage } from './pages/SettingsPage'
import { HistoryStateProvider } from './state/historyState'
import { HomeStateProvider } from './state/homeState'
import { DownloadsStateProvider } from './state/downloadState'

const DOWNLOAD_SECTIONS: DownloadSection[] = ['downloads', 'queue', 'completed', 'cancelled', 'failed']

const SECTION_LABELS: Record<SidebarSection, string> = {
  home: 'Home',
  downloads: 'Downloads',
  queue: 'Queue',
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Failed',
  history: 'History',
  settings: 'Settings'
}

function isDownloadSection(section: SidebarSection): section is DownloadSection {
  return DOWNLOAD_SECTIONS.includes(section as DownloadSection)
}

export default function App() {
  const [section, setSection] = useState<SidebarSection>('home')

  return (
    <HomeStateProvider>
      <HistoryStateProvider>
        <DownloadsStateProvider>
          <div className="app">
            <Sidebar section={section} onNavigate={setSection} />
            <div className="workspace">
              <header className="console-header">
                <div className="console-header-path">
                  <span className="console-header-node">ED</span>
                  <span>Console</span>
                  <span className="console-header-slash">/</span>
                  <span className="console-header-current">{SECTION_LABELS[section]}</span>
                </div>
                <div className="console-header-meta">
                  <span>Local workspace</span>
                  <span className="console-header-dot" aria-hidden="true" />
                </div>
              </header>
              <main className="app-content" aria-label="Workspace">
                {section === 'home' && (
                  <HomePage onNavigateDownloads={() => setSection('downloads')} />
                )}
                {isDownloadSection(section) && <DownloadsPage section={section} />}
                {section === 'history' && <HistoryPage onInspect={() => setSection('home')} />}
                {section === 'settings' && <SettingsPage />}
              </main>
              <ConsoleStatusBar />
            </div>
          </div>
        </DownloadsStateProvider>
      </HistoryStateProvider>
    </HomeStateProvider>
  )
}
