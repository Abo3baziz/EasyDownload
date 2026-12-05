import { useState } from 'react'
import type { AppError } from '../../shared/types/errors'
import type { HistoryEntry } from '../../shared/types/history'
import { useNowTick } from '../hooks/useNowTick'
import { useHistoryState } from '../state/historyState'
import { useHomeState } from '../state/homeState'
import { useLocale } from '../state/preferencesState'
import { useTranslation } from '../state/preferencesState'
import { formatEntryTime, groupHistoryByDay } from '../utils/history'
import { ContextMenu } from './ContextMenu'
import { EmptyState } from './EmptyState'
import { ErrorAlert } from './ErrorAlert'
import { DeleteIcon, InspectIcon } from './icons'
import { MediaThumbnail } from './MediaThumbnail'

interface HistoryMenuState {
  x: number
  y: number
  entry: HistoryEntry
}

export function HistorySection({ onInspect }: { onInspect: (url: string) => void }) {
  const { t, locale } = useLocale()
  const { entries, loaded, error, deleteEntry } = useHistoryState()
  const { setUrl } = useHomeState()
  const [actionError, setActionError] = useState<AppError | null>(null)
  const [menu, setMenu] = useState<HistoryMenuState | null>(null)
  const now = useNowTick(30_000)
  const groups = groupHistoryByDay(entries, now, locale)

  async function handleInspect(entry: HistoryEntry) {
    setActionError(null)
    setUrl(entry.url)
    onInspect(entry.url)
  }

  async function handleDelete(entry: HistoryEntry) {
    setActionError(null)
    const result = await deleteEntry(entry.id)
    if (!result.ok) {
      setActionError(result.error)
    }
  }

  return (
    <section className="history-section">
      {error && <ErrorAlert error={error} />}
      {actionError && <ErrorAlert error={actionError} />}
      {!error && !loaded && <p className="empty-state">{t('history.loading')}</p>}
      {!error && loaded && groups.length === 0 && <EmptyState message={t('history.empty')} />}
      {groups.map((group) => (
        <div key={group.key} className="history-day-group">
          <h3 className="history-day-label">{group.label}</h3>
          <ul className="history-list">
            {group.entries.map((entry) => (
              <HistoryEntryItem
                key={entry.id}
                entry={entry}
                now={now}
                locale={locale}
                onInspect={() => void handleInspect(entry)}
                onDelete={() => void handleDelete(entry)}
                onOpenMenu={(x, y) => setMenu({ x, y, entry })}
              />
            ))}
          </ul>
        </div>
      ))}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={[
            {
              label: t('history.inspectUrl'),
              onSelect: () => void handleInspect(menu.entry)
            },
            {
              label: t('common.delete'),
              danger: true,
              onSelect: () => void handleDelete(menu.entry)
            }
          ]}
          onClose={() => setMenu(null)}
        />
      )}
    </section>
  )
}

function HistoryEntryItem({
  entry,
  now,
  locale,
  onInspect,
  onDelete,
  onOpenMenu
}: {
  entry: HistoryEntry
  now: number
  locale: string
  onInspect: () => void
  onDelete: () => void
  onOpenMenu: (x: number, y: number) => void
}) {
  const { t } = useTranslation()
  return (
    <li
      className="history-entry"
      onContextMenu={(event) => {
        event.preventDefault()
        onOpenMenu(event.clientX, event.clientY)
      }}
    >
      <MediaThumbnail
        src={entry.thumbnail}
        alt={t('history.urlThumbnail')}
        imgClassName="history-thumbnail"
        fallbackClassName="history-thumbnail-fallback"
        retryToken={entry.createdAt}
      />
      <div className="history-entry-main">
        <span className="history-url" title={entry.url}>
          <bdi dir="ltr">{entry.url}</bdi>
        </span>
        <span className="history-meta">
          {t('history.inspected', { time: formatEntryTime(entry.createdAt, now, locale) })}
        </span>
      </div>
      <div className="history-actions">
        <button
          type="button"
          className="btn btn-quiet history-action-btn"
          title={t('history.inspectThisUrl')}
          aria-label={t('history.inspectAria', { url: entry.url })}
          onClick={onInspect}
        >
          <InspectIcon />
          <span>{t('common.inspect')}</span>
        </button>
        <button
          type="button"
          className="btn btn-quiet history-action-btn"
          title={t('history.deleteThisEntry')}
          aria-label={t('history.deleteAria', { url: entry.url })}
          onClick={onDelete}
        >
          <DeleteIcon />
          <span>{t('common.delete')}</span>
        </button>
      </div>
    </li>
  )
}
