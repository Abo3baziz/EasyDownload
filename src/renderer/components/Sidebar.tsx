import { useState } from 'react'
import type { DownloadSection } from '../pages/DownloadsPage'
import { useDownloadMeta } from '../state/downloadState'
import {
  CancelledIcon,
  ChevronDownIcon,
  CompletedIcon,
  ConsoleMarkIcon,
  DownloadIcon,
  FailedIcon,
  HistoryIcon,
  HomeIcon,
  LayersIcon,
  QueueIcon,
  SettingsIcon,
  SidebarCloseIcon,
  SidebarOpenIcon
} from './icons'

export type SidebarSection = 'home' | DownloadSection | 'history' | 'settings'

const DOWNLOAD_ITEMS: ReadonlyArray<{
  id: DownloadSection
  label: string
  icon: (props: { className?: string }) => React.JSX.Element
}> = [
  { id: 'downloads', label: 'Downloads', icon: DownloadIcon },
  { id: 'queue', label: 'Queue', icon: QueueIcon },
  { id: 'completed', label: 'Completed', icon: CompletedIcon },
  { id: 'cancelled', label: 'Cancelled', icon: CancelledIcon },
  { id: 'failed', label: 'Failed', icon: FailedIcon }
]

interface SidebarProps {
  section: SidebarSection
  onNavigate: (section: SidebarSection) => void
}

export function Sidebar({ section, onNavigate }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [groupOpen, setGroupOpen] = useState(true)
  const { counts } = useDownloadMeta()

  const countFor = (id: DownloadSection): number | undefined => {
    if (id === 'downloads') {
      return undefined
    }
    return counts[id]
  }

  return (
    <nav className={collapsed ? 'app-sidebar collapsed' : 'app-sidebar'} aria-label="Primary">
      <div className="sidebar-brand">
        <ConsoleMarkIcon className="sidebar-mark" />
        <div className="sidebar-brand-copy">
          <span className="sidebar-brand-name">EasyDownload</span>
          <span className="sidebar-brand-sub">Media console</span>
        </div>
        <button
          type="button"
          className="sidebar-toggle"
          aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
          onClick={() => setCollapsed((current) => !current)}
        >
          {collapsed ? <SidebarOpenIcon /> : <SidebarCloseIcon />}
        </button>
      </div>
      <ul className="sidebar-list">
        <li className="sidebar-kicker">Console</li>
        <li>
          <SidebarItem
            icon={HomeIcon}
            label="Home"
            active={section === 'home'}
            onClick={() => onNavigate('home')}
          />
        </li>
        <li className="sidebar-group">
          <button
            type="button"
            className={groupOpen ? 'sidebar-group-toggle open' : 'sidebar-group-toggle'}
            aria-expanded={groupOpen}
            aria-controls="download-sections-group"
            aria-label="Download Sections"
            title="Download Sections"
            onClick={() => setGroupOpen((current) => !current)}
          >
            <LayersIcon className="sidebar-icon" />
            <span className="sidebar-label">Download Sections</span>
            <span className="sidebar-chevron">
              <ChevronDownIcon />
            </span>
          </button>
          <div
            id="download-sections-group"
            className={groupOpen ? 'sidebar-group-body open' : 'sidebar-group-body'}
            inert={!groupOpen}
          >
            <ul className="sidebar-group-items">
              {DOWNLOAD_ITEMS.map((item) => (
                <li key={item.id}>
                  <SidebarItem
                    icon={item.icon}
                    label={item.label}
                    active={section === item.id}
                    count={countFor(item.id)}
                    onClick={() => onNavigate(item.id)}
                  />
                </li>
              ))}
            </ul>
          </div>
        </li>
        <li className="sidebar-kicker sidebar-kicker-secondary">Library</li>
        <li>
          <SidebarItem
            icon={HistoryIcon}
            label="History"
            active={section === 'history'}
            onClick={() => onNavigate('history')}
          />
        </li>
        <li>
          <SidebarItem
            icon={SettingsIcon}
            label="Settings"
            active={section === 'settings'}
            onClick={() => onNavigate('settings')}
          />
        </li>
      </ul>
      <div className="sidebar-footer">
        <span className="sidebar-footer-code">OUT</span>
        <span className="sidebar-footer-label">Local files</span>
      </div>
    </nav>
  )
}

function SidebarItem({
  icon: Icon,
  label,
  active,
  count,
  onClick
}: {
  icon: (props: { className?: string }) => React.JSX.Element
  label: string
  active: boolean
  count?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={active ? 'sidebar-item active' : 'sidebar-item'}
      aria-current={active ? 'page' : undefined}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon className="sidebar-icon" />
      <span className="sidebar-label">{label}</span>
      {count !== undefined && count > 0 && <span className="sidebar-badge">{count}</span>}
    </button>
  )
}
