// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PreloadApi } from '../../shared/types/preload'
import { ThemeProvider, useTheme } from './themeState'

function settingsResult(theme: string) {
  return {
    ok: true,
    data: { downloadDirectory: 'C:\\Downloads', notificationsEnabled: true, concurrencyLimit: 1, theme, language: 'system', direction: 'system', proxy: { enabled: false, url: '', username: '', password: '' } }
  }
}

function Consumer() {
  const { preference, applyPreference } = useTheme()
  return (
    <>
      <span data-testid="preference">{preference}</span>
      <button type="button" onClick={() => applyPreference('dark')}>
        Use dark
      </button>
    </>
  )
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    delete document.documentElement.dataset['theme']
  })

  afterEach(() => {
    delete document.documentElement.dataset['theme']
    // @ts-expect-error test cleanup
    delete window.mediaDownloader
  })

  it('applies the persisted preference to the document', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult('dark'))
    } as unknown as PreloadApi

    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>
    )

    await waitFor(() => {
      expect(document.documentElement.dataset['theme']).toBe('dark')
    })
    expect(screen.getByTestId('preference')).toHaveTextContent('dark')
  })

  it('applies preference changes immediately', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult('light'))
    } as unknown as PreloadApi

    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>
    )

    await waitFor(() => {
      expect(document.documentElement.dataset['theme']).toBe('light')
    })

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Use dark' }))
    })

    expect(document.documentElement.dataset['theme']).toBe('dark')
    expect(screen.getByTestId('preference')).toHaveTextContent('dark')
  })

  it('keeps the system default when settings cannot be loaded', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockRejectedValue(new Error('offline'))
    } as unknown as PreloadApi

    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>
    )

    await waitFor(() => {
      expect(document.documentElement.dataset['theme']).toBe('system')
    })
  })
})
