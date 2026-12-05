// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PreloadApi } from '../../shared/types/preload'
import { DirectionProvider, useDirection } from './directionState'

function settingsResult(direction: string) {
  return {
    ok: true,
    data: {
      downloadDirectory: 'C:\\Downloads',
      notificationsEnabled: true,
      concurrencyLimit: 1,
      theme: 'system',
      language: 'system',
      direction,
      proxy: { enabled: false, url: '', username: '', password: '' }
    }
  }
}

function Consumer() {
  const { preference, resolved, applyPreference } = useDirection()
  return (
    <>
      <span data-testid="preference">{preference}</span>
      <span data-testid="resolved">{resolved}</span>
      <button type="button" onClick={() => applyPreference('rtl')}>
        Use RTL
      </button>
    </>
  )
}

describe('DirectionProvider', () => {
  const originalLanguages = window.navigator.languages

  beforeEach(() => {
    document.documentElement.dir = 'ltr'
  })

  afterEach(() => {
    document.documentElement.dir = 'ltr'
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: originalLanguages
    })
    // @ts-expect-error test cleanup
    delete window.mediaDownloader
  })

  it('applies the persisted direction to the document', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult('rtl'))
    } as unknown as PreloadApi

    render(
      <DirectionProvider>
        <Consumer />
      </DirectionProvider>
    )

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl')
    })
    expect(screen.getByTestId('preference')).toHaveTextContent('rtl')
    expect(screen.getByTestId('resolved')).toHaveTextContent('rtl')
  })

  it('follows an RTL system language when the preference is system', async () => {
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: ['ar-EG', 'en-US']
    })
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult('system'))
    } as unknown as PreloadApi

    render(
      <DirectionProvider>
        <Consumer />
      </DirectionProvider>
    )

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl')
    })
    expect(screen.getByTestId('resolved')).toHaveTextContent('rtl')
  })

  it('applies preference changes immediately', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult('ltr'))
    } as unknown as PreloadApi

    render(
      <DirectionProvider>
        <Consumer />
      </DirectionProvider>
    )

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('ltr')
    })

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Use RTL' }))
    })

    expect(document.documentElement.dir).toBe('rtl')
    expect(screen.getByTestId('preference')).toHaveTextContent('rtl')
  })

  it('keeps the system direction when settings cannot be loaded', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockRejectedValue(new Error('offline'))
    } as unknown as PreloadApi

    render(
      <DirectionProvider>
        <Consumer />
      </DirectionProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('preference')).toHaveTextContent('system')
    })
    expect(document.documentElement.dir).toBe('ltr')
  })
})
