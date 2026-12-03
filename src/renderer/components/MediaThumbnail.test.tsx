// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MediaThumbnail } from './MediaThumbnail'

describe('MediaThumbnail', () => {
  it('shows a fallback for a missing thumbnail', () => {
    render(<MediaThumbnail alt='Video thumbnail' />)

    expect(screen.getByText('No thumbnail')).toBeInTheDocument()
  })

  it('falls back after an image error and retries when the source changes', () => {
    const { rerender } = render(
      <MediaThumbnail src='https://example.com/broken.jpg' alt='Video thumbnail' />
    )
    const image = screen.getByRole('img', { name: 'Video thumbnail' })

    fireEvent.error(image)

    expect(screen.getByText('No thumbnail')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Video thumbnail' })).not.toBeInTheDocument()

    rerender(<MediaThumbnail src='https://example.com/fixed.jpg' alt='Video thumbnail' />)

    expect(screen.getByRole('img', { name: 'Video thumbnail' })).toHaveAttribute(
      'src',
      'https://example.com/fixed.jpg'
    )
  })

  it('retries the same source when the retry token changes', () => {
    const { rerender } = render(
      <MediaThumbnail
        src='https://example.com/thumb.jpg'
        alt='Video thumbnail'
        retryToken={1}
      />
    )
    fireEvent.error(screen.getByRole('img', { name: 'Video thumbnail' }))
    expect(screen.getByText('No thumbnail')).toBeInTheDocument()

    rerender(
      <MediaThumbnail
        src='https://example.com/thumb.jpg'
        alt='Video thumbnail'
        retryToken={2}
      />
    )

    expect(screen.getByRole('img', { name: 'Video thumbnail' })).toHaveAttribute(
      'src',
      'https://example.com/thumb.jpg'
    )
  })
})
