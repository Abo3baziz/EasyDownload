import { useEffect, useState } from 'react'
import type { DownloadSection } from '../pages/DownloadsPage'
import type { TranslationKey } from '../../shared/i18n'
import { useDownloadMeta } from '../state/downloadState'
import { useTranslation } from '../state/preferencesState'
import {
  CancelledIcon,
  ChevronDownIcon,
  CompletedIcon,
  DownloadIcon,
  FailedIcon,
  FolderIcon,
  HistoryIcon,
  HomeIcon,
  QueueIcon,
  SettingsIcon,
  SidebarCloseIcon,
  SidebarOpenIcon
} from './icons'

export type SidebarSection = 'home' | DownloadSection | 'history' | 'settings'

const DOWNLOAD_ITEMS: ReadonlyArray<{
  id: DownloadSection
  labelKey: TranslationKey
  icon: (props: { className?: string }) => React.JSX.Element
}> = [
  { id: 'downloads', labelKey: 'section.downloads', icon: DownloadIcon },
  { id: 'queue', labelKey: 'section.queue', icon: QueueIcon },
  { id: 'completed', labelKey: 'section.completed', icon: CompletedIcon },
  { id: 'cancelled', labelKey: 'section.cancelled', icon: CancelledIcon },
  { id: 'failed', labelKey: 'section.failed', icon: FailedIcon }
]

interface SidebarProps {
  section: SidebarSection
  onNavigate: (section: SidebarSection) => void
}

export function Sidebar({ section, onNavigate }: SidebarProps) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState(false)
  const [groupOpen, setGroupOpen] = useState(true)
  const { counts } = useDownloadMeta()

  useEffect(() => {
    const toggle = () => setCollapsed((current) => !current)
    window.addEventListener('app:toggle-sidebar', toggle)
    return () => window.removeEventListener('app:toggle-sidebar', toggle)
  }, [])

  const countFor = (id: DownloadSection): number | undefined => {
    if (id === 'downloads') {
      return undefined
    }
    return counts[id]
  }

  return (
    <nav
      className={collapsed ? 'app-sidebar collapsed' : 'app-sidebar'}
      aria-label={t('nav.primary')}
    >
      <div className="sidebar-heading" aria-hidden={collapsed}>
        <span className="sidebar-heading-label">{t('sidebar.library')}</span>
      </div>

      <ul className="sidebar-list">
        <li>
          <SidebarItem
            icon={HomeIcon}
            label={t('nav.home')}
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
            aria-label={t('sidebar.downloadSections')}
            title={t('sidebar.downloadSections')}
            onClick={() => setGroupOpen((current) => !current)}
          >
            <FolderIcon className="sidebar-icon" />
            <span className="sidebar-label">{t('sidebar.downloadSections')}</span>
            <span className="sidebar-chevron">
              <ChevronDownIcon />
            </span>
          </button>
          <div
            id="download-sections-group"
            className={groupOpen ? 'sidebar-group-body open' : 'sidebar-group-body'}
          >
            <ul className="sidebar-group-items">
              {DOWNLOAD_ITEMS.map((item) => (
                <li key={item.id}>
                  <SidebarItem
                    icon={item.icon}
                    label={t(item.labelKey)}
                    active={section === item.id}
                    count={countFor(item.id)}
                    onClick={() => onNavigate(item.id)}
                  />
                </li>
              ))}
            </ul>
          </div>
        </li>
        <li className="sidebar-spacer" aria-hidden="true" />
        <li>
          <SidebarItem
            icon={HistoryIcon}
            label={t('section.history')}
            active={section === 'history'}
            onClick={() => onNavigate('history')}
          />
        </li>
        <li>
          <SidebarItem
            icon={SettingsIcon}
            label={t('section.settings')}
            active={section === 'settings'}
            onClick={() => onNavigate('settings')}
          />
        </li>
      </ul>

      <button
        type="button"
        className="sidebar-toggle"
        aria-label={collapsed ? t('sidebar.show') : t('sidebar.hide')}
        title={collapsed ? t('sidebar.show') : t('sidebar.hide')}
        onClick={() => setCollapsed((current) => !current)}
      >
        {collapsed ? <SidebarOpenIcon className="icon-directional" /> : <SidebarCloseIcon className="icon-directional" />}
        <span className="sidebar-label">{t('sidebar.hide')}</span>
      </button>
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
