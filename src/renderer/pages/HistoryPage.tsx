import { HistorySection } from '../components/HistorySection'
import { useTranslation } from '../state/preferencesState'

export function HistoryPage({ onInspect }: { onInspect: (url: string) => void }) {
  const { t } = useTranslation()
  return (
    <section className="page page-history">
      <header className="page-heading">
        <p className="page-eyebrow">{t('history.pageEyebrow')}</p>
        <h1>{t('section.history')}</h1>
        <p className="page-lede">{t('history.pageLede')}</p>
      </header>
      <HistorySection onInspect={onInspect} />
    </section>
  )
}
