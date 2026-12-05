// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppSettings } from '../../shared/types/settings'
import type { PreloadApi } from '../../shared/types/preload'
import { PreferencesProvider, usePreferences } from './preferencesState'

function settingsResult(overrides: Partial<AppSettings> = {}) {
  return {
    ok: true,
    data: {
      downloadDirectory: 'C:\\Downloads',
      notificationsEnabled: true,
      concurrencyLimit: 1,
      theme: 'system',
      language: 'system',
      direction: 'system',
      proxy: { enabled: false, url: '', username: '', password: '' },
      ...overrides
    } satisfies AppSettings
  }
}

function Consumer() {
  const { theme, languagePreference, language, direction, locale, t, applyPreferences } =
    usePreferences()
  return (
    <>
      <span data-testid="theme">{theme}</span>
      <span data-testid="preference">{languagePreference}</span>
      <span data-testid="language">{language}</span>
      <span data-testid="direction">{direction}</span>
      <span data-testid="locale">{locale}</span>
      <span data-testid="label">{t('notification.complete')}</span>
      <button
        type="button"
        onClick={() =>
          applyPreferences({ theme: 'light', language: 'ar', direction: 'system' })
        }
      >
        Use Arabic
      </button>
      <button
        type="button"
        onClick={() =>
          applyPreferences({ theme: 'dark', language: 'en', direction: 'system' })
        }
      >
        Use English
      </button>
      <button
        type="button"
        onClick={() =>
          applyPreferences({ theme: 'system', language: 'ar', direction: 'ltr' })
        }
      >
        Use Arabic LTR
      </button>
    </>
  )
}

describe('PreferencesProvider', () => {
  const originalLanguages = window.navigator.languages

  beforeEach(() => {
    document.documentElement.dir = 'ltr'
    document.documentElement.lang = 'en'
    delete document.documentElement.dataset['theme']
  })

  afterEach(() => {
    document.documentElement.dir = 'ltr'
    document.documentElement.lang = 'en'
    delete document.documentElement.dataset['theme']
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: originalLanguages
    })
    // @ts-expect-error test cleanup
    delete window.mediaDownloader
  })

  function renderProvider() {
    return render(
      <PreferencesProvider>
        <Consumer />
      </PreferencesProvider>
    )
  }

  it('applies the persisted language, direction, and theme together', async () => {
    window.mediaDownloader = {
      getSettings: vi
        .fn()
        .mockResolvedValue(settingsResult({ theme: 'dark', language: 'ar', direction: 'system' }))
    } as unknown as PreloadApi

    renderProvider()

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl')
    })
    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dataset['theme']).toBe('dark')
    expect(screen.getByTestId('language')).toHaveTextContent('ar')
    expect(screen.getByTestId('direction')).toHaveTextContent('rtl')
    expect(screen.getByTestId('label')).toHaveTextContent('اكتمل التنزيل')
  })

  it('follows an Arabic system language for the system preference', async () => {
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: ['ar-EG', 'en-US']
    })
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult())
    } as unknown as PreloadApi

    renderProvider()

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl')
    })
    expect(document.documentElement.lang).toBe('ar')
    expect(screen.getByTestId('language')).toHaveTextContent('ar')
  })

  it('switches language, direction, and labels immediately', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult())
    } as unknown as PreloadApi

    renderProvider()

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('ltr')
    })

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Use Arabic' }))
    })

    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dataset['theme']).toBe('light')
    expect(screen.getByTestId('preference')).toHaveTextContent('ar')
    expect(screen.getByTestId('label')).toHaveTextContent('اكتمل التنزيل')

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Use English' }))
    })

    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByTestId('label')).toHaveTextContent('Download complete')
  })

  it('lets a manual direction override the language direction', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(settingsResult())
    } as unknown as PreloadApi

    renderProvider()

    await waitFor(() => {
      expect(screen.getByTestId('language')).toHaveTextContent('en')
    })

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Use Arabic LTR' }))
    })

    expect(screen.getByTestId('language')).toHaveTextContent('ar')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('ar')
  })

  it('keeps the resolved system language when settings cannot be loaded', async () => {
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: ['en-US']
    })
    window.mediaDownloader = {
      getSettings: vi.fn().mockRejectedValue(new Error('offline'))
    } as unknown as PreloadApi

    renderProvider()

    await waitFor(() => {
      expect(screen.getByTestId('preference')).toHaveTextContent('system')
    })
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByTestId('label')).toHaveTextContent('Download complete')
  })
})
