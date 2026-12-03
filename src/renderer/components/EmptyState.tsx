export function EmptyState({ message }: { message: string }) {
  return (
    <div className="empty-state">
      <span className="empty-state-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <p>{message}</p>
    </div>
  )
}
