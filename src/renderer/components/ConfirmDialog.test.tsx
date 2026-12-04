// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

describe('ConfirmDialog', () => {
  it('labels the dialog and confirms the destructive action', () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Remove download?"
        description="The file stays on disk."
        confirmLabel="Remove"
        onConfirm={onConfirm}
        onCancel={() => undefined}
      />
    )

    expect(screen.getByRole('dialog', { name: 'Remove download?' })).toBeInTheDocument()
    expect(screen.getByText('The file stays on disk.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('cancels with the cancel button and Escape', () => {
    const onCancel = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Clear history?"
        description="Records only."
        confirmLabel="Clear all"
        onConfirm={() => undefined}
        onCancel={onCancel}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(2)
  })

  it('renders nothing while closed', () => {
    render(
      <ConfirmDialog
        open={false}
        title="Remove download?"
        description="The file stays on disk."
        confirmLabel="Remove"
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
