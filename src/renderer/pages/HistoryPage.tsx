import { HistorySection } from '../components/HistorySection'

export function HistoryPage({ onInspect }: { onInspect: (url: string) => void }) {
  return (
    <section className="page page-history">
      <header className="page-heading">
        <p className="page-eyebrow">Recent activity</p>
        <h1>History</h1>
        <p className="page-lede">
          Links you inspected recently. Select one to inspect it again, or delete the entry.
        </p>
      </header>
      <HistorySection onInspect={onInspect} />
    </section>
  )
}
