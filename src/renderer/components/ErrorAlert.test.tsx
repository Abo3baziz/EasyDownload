// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PreloadApi } from '../../shared/types/preload'
import { PreferencesProvider } from '../state/preferencesState'
import { ErrorAlert } from './ErrorAlert'

function arabicSettings() {
  return {
    ok: true,
    data: {
      downloadDirectory: 'C:\\Downloads',
      notificationsEnabled: true,
      concurrencyLimit: 1,
      theme: 'system',
      language: 'ar',
      direction: 'system',
      proxy: { enabled: false, url: '', username: '', password: '' }
    }
  }
}

describe('ErrorAlert', () => {
  afterEach(() => {
    document.documentElement.lang = 'en'
    document.documentElement.dir = 'ltr'
    // @ts-expect-error test cleanup
    delete window.mediaDownloader
  })

  it('uses a readable English heading and keeps the diagnostic message', () => {
    render(
      <ErrorAlert
        error={{
          code: 'NetworkError',
          message: 'The network request failed.',
          details: 'Connection reset by peer'
        }}
      />
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Network error')
    expect(screen.getByRole('alert')).toHaveTextContent('The network request failed.')
    expect(screen.getByRole('alert')).toHaveTextContent('Connection reset by peer')
  })

  it('localizes the heading in Arabic while keeping the technical diagnostic', async () => {
    window.mediaDownloader = {
      getSettings: vi.fn().mockResolvedValue(arabicSettings())
    } as unknown as PreloadApi

    render(
      <PreferencesProvider>
        <ErrorAlert
          error={{
            code: 'NetworkError',
            message: 'The network request failed.',
            details: 'Connection reset by peer'
          }}
        />
      </PreferencesProvider>
    )

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('خطأ في الشبكة')
    })
    expect(screen.getByRole('alert')).toHaveTextContent('The network request failed.')
    expect(screen.getByRole('alert')).toHaveTextContent('Connection reset by peer')
  })
})
