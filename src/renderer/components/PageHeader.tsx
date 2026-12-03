import type { ReactNode } from 'react'

export function PageHeader({
  eyebrow,
  title,
  meta,
  children
}: {
  eyebrow: string
  title: string
  meta?: string
  children?: ReactNode
}) {
  return (
    <header className="page-header">
      <div className="page-heading">
        <span className="page-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {meta && <span className="page-meta">{meta}</span>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  )
}
