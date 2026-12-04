import { HistorySection } from '../components/HistorySection'
import { PageHeader } from '../components/PageHeader'

export function HistoryPage({ onInspect }: { onInspect: (url: string) => void }) {
  return (
    <section className="page history-page">
      <PageHeader eyebrow="Session log" title="History" meta="Inspection archive" />
      <HistorySection onInspect={onInspect} />
    </section>
  )
}
