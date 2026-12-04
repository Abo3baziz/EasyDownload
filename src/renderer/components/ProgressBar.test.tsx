// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProgressBar } from './ProgressBar'

describe('ProgressBar', () => {
  it('exposes a determinate value and moves the fill with a transform', () => {
    const { container } = render(
      <ProgressBar percent={42} status="downloading" ariaLabel="Video download progress" />
    )

    const bar = screen.getByRole('progressbar', { name: 'Video download progress' })
    expect(bar).toHaveAttribute('aria-valuenow', '42')
    expect(bar).toHaveAttribute('data-state', 'downloading')
    expect(container.querySelector('.progress-fill')).toHaveStyle({ transform: 'scaleX(0.42)' })
  })

  it('clamps out-of-range values', () => {
    const { rerender, container } = render(
      <ProgressBar percent={140} status="downloading" ariaLabel="Progress" />
    )
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
    expect(container.querySelector('.progress-fill')).toHaveStyle({ transform: 'scaleX(1)' })

    rerender(<ProgressBar percent={-10} status="downloading" ariaLabel="Progress" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(container.querySelector('.progress-fill')).toHaveStyle({ transform: 'scaleX(0)' })
  })

  it('uses an indeterminate state only while progress is genuinely unknown', () => {
    const { rerender, container } = render(
      <ProgressBar status="inspecting" ariaLabel="Progress" />
    )
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow')
    expect(container.querySelector('.progress-track')).toHaveClass('progress-indeterminate')

    rerender(<ProgressBar status="queued" ariaLabel="Progress" />)
    expect(container.querySelector('.progress-track')).not.toHaveClass('progress-indeterminate')

    rerender(<ProgressBar status="downloading" ariaLabel="Progress" />)
    expect(container.querySelector('.progress-track')).toHaveClass('progress-indeterminate')
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Progress unavailable'
    )

    rerender(<ProgressBar percent={0} status="queued" ariaLabel="Progress" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })
})
