// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContextMenu } from './ContextMenu'

function renderAt(x: number, y: number) {
  return render(
    <ContextMenu
      x={x}
      y={y}
      items={[{ label: 'Pause', onSelect: vi.fn() }]}
      onClose={vi.fn()}
    />
  )
}

describe('ContextMenu', () => {
  afterEach(() => {
    document.documentElement.dir = 'ltr'
  })

  it('anchors a left-to-right menu to the pointer', () => {
    renderAt(500, 200)

    expect(screen.getByRole('menu')).toHaveStyle({ left: '500px', top: '200px' })
  })

  it('anchors a right-to-left menu by its inline-start edge', () => {
    document.documentElement.dir = 'rtl'
    renderAt(500, 200)

    expect(screen.getByRole('menu')).toHaveStyle({ left: '284px', top: '200px' })
  })
})
