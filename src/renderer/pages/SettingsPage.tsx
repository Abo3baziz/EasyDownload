import { useEffect, useState } from 'react'
import type { DependencyStatus } from '../../shared/types/dependencies'
import type { AppError } from '../../shared/types/errors'
import { DEFAULT_SETTINGS } from '../../shared/constants/defaults'
import type { AppSettings, DirectionPreference, ThemePreference } from '../../shared/types/settings'
import { proxySettingsError } from '../../shared/utils/proxy'
import { ErrorAlert } from '../components/ErrorAlert'
import { useMediaDownloader } from '../hooks/useMediaDownloader'
import { useTheme } from '../state/themeState'
import { useDirection } from '../state/directionState'

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string; hint: string }> = [
  { value: 'system', label: 'System', hint: 'Follow the operating system.' },
  { value: 'light', label: 'Light', hint: 'The Quiet Desk light palette.' },
  { value: 'dark', label: 'Dark', hint: 'Reduced glare in low light.' }
]

const DIRECTION_OPTIONS: ReadonlyArray<{
  value: DirectionPreference
  label: string
  hint: string
}> = [
  { value: 'system', label: 'System', hint: 'Follow the operating system language.' },
  { value: 'ltr', label: 'Left to right', hint: 'Standard layout for English.' },
  {
    value: 'rtl',
    label: 'Right to left',
    hint: 'For Arabic, Hebrew, Persian, and other RTL languages.'
  }
]

export function parseConcurrencyLimit(raw: string): number {
  const parsed = Number(raw)
  if (raw.trim() === '' || !Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.concurrencyLimit
  }
  return Math.min(
    DEFAULT_SETTINGS.maxConcurrencyLimit,
    Math.max(DEFAULT_SETTINGS.minConcurrencyLimit, Math.floor(parsed))
  )
}

export function SettingsPage() {
  const api = useMediaDownloader()
  const { applyPreference } = useTheme()
  const { applyPreference: applyDirection } = useDirection()
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [dependencies, setDependencies] = useState<DependencyStatus[] | null>(null)
  const [dependencyError, setDependencyError] = useState<AppError | null>(null)
  const [loadError, setLoadError] = useState<AppError | null>(null)
  const [saveError, setSaveError] = useState<AppError | null>(null)
  const [proxyError, setProxyError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const result = await api.getSettings()
        if (cancelled) return
        if (result.ok) {
          setSettings(result.data)
        } else {
          setLoadError(result.error)
        }
      } catch (err) {
        if (cancelled) return
        setLoadError({
          code: 'UnknownError',
          message: err instanceof Error ? err.message : String(err)
        })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [api])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const result = await api.getDependencies()
        if (cancelled) return
        if (result.ok) {
          setDependencies(result.data)
        } else {
          setDependencyError(result.error)
        }
      } catch (err) {
        if (cancelled) return
        setDependencyError({
          code: 'UnknownError',
          message: err instanceof Error ? err.message : String(err)
        })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [api])

  async function handleChooseDirectory() {
    setBusy(true)
    setSaveError(null)
    try {
      const result = await api.selectDownloadDirectory()
      if (result.ok) {
        if (result.data) {
          setSettings((current) =>
            current
              ? { ...current, downloadDirectory: result.data!.downloadDirectory }
              : result.data
          )
        }
      } else {
        setSaveError(result.error)
      }
    } catch (err) {
      setSaveError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err)
      })
    } finally {
      setBusy(false)
    }
  }

  function updateProxy(patch: Partial<AppSettings['proxy']>) {
    setSettings((current) =>
      current ? { ...current, proxy: { ...current.proxy, ...patch } } : current
    )
    setProxyError(null)
  }

  async function handleSave() {
    if (!settings) return
    const proxyMessage = proxySettingsError(settings.proxy)
    if (proxyMessage) {
      setSaved(false)
      setSaveError(null)
      setProxyError(proxyMessage)
      return
    }
    setProxyError(null)
    setBusy(true)
    setSaved(false)
    setSaveError(null)
    try {
      const result = await api.updateSettings({
        notificationsEnabled: settings.notificationsEnabled,
        concurrencyLimit: settings.concurrencyLimit,
        theme: settings.theme,
        language: settings.language,
        direction: settings.direction,
        proxy: settings.proxy
      })
      if (result.ok) {
        setSettings(result.data)
        applyPreference(result.data.theme)
        applyDirection(result.data.direction)
        setSaved(true)
      } else {
        setSaveError(result.error)
      }
    } catch (err) {
      setSaveError({
        code: 'UnknownError',
        message: err instanceof Error ? err.message : String(err)
      })
    } finally {
      setBusy(false)
    }
  }

  if (loadError) {
    return (
      <section className="page">
        <header className="page-heading">
          <p className="page-eyebrow">Preferences</p>
          <h1>Settings</h1>
        </header>
        <ErrorAlert error={loadError} />
      </section>
    )
  }

  if (!settings) {
    return (
      <section className="page">
        <header className="page-heading">
          <p className="page-eyebrow">Preferences</p>
          <h1>Settings</h1>
        </header>
        <p className="loading-note">Loading settings…</p>
      </section>
    )
  }

  return (
    <section className="page page-settings">
      <header className="page-heading">
        <p className="page-eyebrow">Preferences</p>
        <h1>Settings</h1>
        <p className="page-lede">
          Choose where files go and how the downloader behaves. Changes apply to new downloads.
        </p>
      </header>

      {saveError && <ErrorAlert error={saveError} />}

      <form
        className="settings-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void handleSave()
        }}
      >
        <section className="settings-panel" aria-labelledby="settings-appearance-heading">
          <div className="settings-panel-heading">
            <h2 id="settings-appearance-heading">Appearance</h2>
            <p>Match the system or choose a theme and layout direction.</p>
          </div>
          <div className="theme-options" role="radiogroup" aria-label="Theme">
            {THEME_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={
                  settings.theme === option.value ? 'theme-option selected' : 'theme-option'
                }
              >
                <input
                  type="radio"
                  name="theme"
                  value={option.value}
                  checked={settings.theme === option.value}
                  aria-label={option.label}
                  onChange={() => setSettings({ ...settings, theme: option.value })}
                />
                <span className="theme-option-copy">
                  <span className="theme-option-label">{option.label}</span>
                  <span className="theme-option-hint">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="field settings-direction">
            <span id="settings-direction-label">Layout direction</span>
            <div
              className="theme-options"
              role="radiogroup"
              aria-labelledby="settings-direction-label"
            >
              {DIRECTION_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={
                    settings.direction === option.value ? 'theme-option selected' : 'theme-option'
                  }
                >
                  <input
                    type="radio"
                    name="direction"
                    value={option.value}
                    checked={settings.direction === option.value}
                    aria-label={option.label}
                    onChange={() => setSettings({ ...settings, direction: option.value })}
                  />
                  <span className="theme-option-copy">
                    <span className="theme-option-label">{option.label}</span>
                    <span className="theme-option-hint">{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
            <span className="field-hint">
              Interface text stays in English; this controls the layout direction.
            </span>
          </div>
          <p className="field-hint">Applied when you save settings.</p>
        </section>

        <section className="settings-panel" aria-labelledby="settings-downloads-heading">
          <div className="settings-panel-heading">
            <h2 id="settings-downloads-heading">Downloads</h2>
            <p>Where new files are saved.</p>
          </div>
          <label className="field">
            <span>Download directory</span>
            <div className="directory-row">
              <input
                type="text"
                value={settings.downloadDirectory}
                readOnly
                aria-label="Download directory"
              />
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => void handleChooseDirectory()}
              >
                Choose…
              </button>
            </div>
            <span className="field-hint">
              Playlists are saved in their own folder inside this directory.
            </span>
          </label>
        </section>

        <section className="settings-panel" aria-labelledby="settings-proxy-heading">
          <div className="settings-panel-heading">
            <h2 id="settings-proxy-heading">Proxy</h2>
            <p>Route network requests through an HTTP or SOCKS proxy.</p>
          </div>

          <label className="field checkbox-row">
            <input
              type="checkbox"
              checked={settings.proxy.enabled}
              aria-label="Use a proxy"
              onChange={(event) => updateProxy({ enabled: event.target.checked })}
            />
            <span>Use a proxy</span>
            <span className="field-hint">
              Applies to inspections and downloads. Changes take effect on the next request.
            </span>
          </label>

          <label className="field">
            <span>Proxy URL</span>
            <input
              type="url"
              value={settings.proxy.url}
              placeholder="http://127.0.0.1:8080"
              aria-label="Proxy URL"
              aria-invalid={proxyError ? true : undefined}
              disabled={!settings.proxy.enabled}
              spellCheck={false}
              onChange={(event) => updateProxy({ url: event.target.value })}
            />
            <span className="field-hint">
              HTTP, HTTPS, SOCKS4, SOCKS4A, SOCKS5, or SOCKS5H. Leave credentials out of the
              URL.
            </span>
          </label>

          <div className="proxy-credentials">
            <label className="field">
              <span>Username</span>
              <input
                type="text"
                value={settings.proxy.username}
                autoComplete="off"
                aria-label="Proxy username"
                aria-invalid={proxyError ? true : undefined}
                disabled={!settings.proxy.enabled}
                spellCheck={false}
                onChange={(event) => updateProxy({ username: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={settings.proxy.password}
                autoComplete="off"
                aria-label="Proxy password"
                disabled={!settings.proxy.enabled}
                onChange={(event) => updateProxy({ password: event.target.value })}
              />
            </label>
          </div>
          <span className="field-hint">
            Authentication is optional. Credentials are stored only in the local settings file
            and are never written to logs or errors.
          </span>

          {proxyError && (
            <p className="field-error" role="alert">
              {proxyError}
            </p>
          )}
        </section>

        <section className="settings-panel" aria-labelledby="settings-behaviour-heading">
          <div className="settings-panel-heading">
            <h2 id="settings-behaviour-heading">Behaviour</h2>
            <p>Notifications and parallel transfers.</p>
          </div>

          <label className="field checkbox-row">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              aria-label="Enable desktop notifications"
              onChange={(event) =>
                setSettings({ ...settings, notificationsEnabled: event.target.checked })
              }
            />
            <span>Enable desktop notifications</span>
            <span className="field-hint">Show a system notification when a download finishes.</span>
          </label>

          <label className="field">
            <span>Concurrent downloads</span>
            <input
              className="number-input"
              type="number"
              min={DEFAULT_SETTINGS.minConcurrencyLimit}
              max={DEFAULT_SETTINGS.maxConcurrencyLimit}
              value={settings.concurrencyLimit}
              aria-label="Concurrent downloads"
              onChange={(event) =>
                setSettings({
                  ...settings,
                  concurrencyLimit: parseConcurrencyLimit(event.target.value)
                })
              }
            />
            <span className="field-hint">
              From {DEFAULT_SETTINGS.minConcurrencyLimit} to{' '}
              {DEFAULT_SETTINGS.maxConcurrencyLimit}. Playlist videos download one at a time.
            </span>
          </label>
        </section>

        <div className="settings-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save settings'}
          </button>
          {saved && (
            <span className="saved-note" role="status">
              Settings saved.
            </span>
          )}
        </div>
      </form>

      <section
        className="settings-panel dependencies"
        aria-label="Dependencies"
        aria-busy={!dependencies && !dependencyError}
      >
        <div className="settings-panel-heading">
          <h2>Dependencies</h2>
          <p>The media engine and encoder used by downloads.</p>
        </div>
        {dependencyError && <ErrorAlert error={dependencyError} />}
        {!dependencies && !dependencyError && (
          <p role="status" className="loading-note">
            Checking dependencies…
          </p>
        )}
        {dependencies && (
          <ul className="dependency-list" aria-live="polite">
            {dependencies.map((dependency) => (
              <li key={dependency.name}>
                <span className="dependency-name">
                  <span
                    className={dependency.available ? 'status-dot ok' : 'status-dot missing'}
                    aria-hidden="true"
                  />
                  {dependencyLabel(dependency.name)}
                </span>
                <span className={dependency.available ? 'dependency-ok' : 'dependency-missing'}>
                  {dependency.available ? (dependency.version ?? 'Available') : 'Not available'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}

function dependencyLabel(name: DependencyStatus['name']): string {
  return name === 'yt-dlp' ? 'yt-dlp' : 'FFmpeg'
}
