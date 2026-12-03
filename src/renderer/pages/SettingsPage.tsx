import { useEffect, useState } from 'react'
import type { DependencyStatus } from '../../shared/types/dependencies'
import type { AppError } from '../../shared/types/errors'
import type { AppSettings } from '../../shared/types/settings'
import { DEFAULT_SETTINGS } from '../../shared/constants/defaults'
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeader } from '../components/PageHeader'
import { useMediaDownloader } from '../hooks/useMediaDownloader'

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
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [dependencies, setDependencies] = useState<DependencyStatus[] | null>(null)
  const [dependencyError, setDependencyError] = useState<AppError | null>(null)
  const [loadError, setLoadError] = useState<AppError | null>(null)
  const [saveError, setSaveError] = useState<AppError | null>(null)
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

  async function handleSave() {
    if (!settings) return
    setBusy(true)
    setSaved(false)
    setSaveError(null)
    try {
      const result = await api.updateSettings({
        notificationsEnabled: settings.notificationsEnabled,
        concurrencyLimit: settings.concurrencyLimit
      })
      if (result.ok) {
        setSettings(result.data)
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
      <section className="page settings-page">
        <PageHeader eyebrow="Configuration" title="Settings" />
        <ErrorAlert error={loadError} />
      </section>
    )
  }

  if (!settings) {
    return (
      <section className="page settings-page">
        <PageHeader eyebrow="Configuration" title="Settings" />
        <p className="settings-loading">Loading console configuration…</p>
      </section>
    )
  }

  return (
    <section className="page settings-page">
      <PageHeader eyebrow="Configuration" title="Settings" meta="Local engine" />
      {saveError && <ErrorAlert error={saveError} />}
      <form
        className="settings-form"
        onSubmit={(event) => {
          event.preventDefault()
          void handleSave()
        }}
      >
        <div className="settings-grid">
          <section className="settings-panel">
            <div className="settings-panel-head">
              <span className="panel-code">01</span>
              <h2>Storage</h2>
            </div>
            <div className="settings-panel-body">
              <label className="field">
                <span>Download directory</span>
                <div className="directory-row">
                  <input
                    type="text"
                    value={settings.downloadDirectory}
                    readOnly
                    aria-label="Download directory"
                  />
                  <button type="button" className="btn" disabled={busy} onClick={() => void handleChooseDirectory()}>
                    Choose…
                  </button>
                </div>
              </label>
              <p className="settings-hint">
                Final files are written here. Temporary fragments stay inside the app workspace.
              </p>
            </div>
          </section>

          <section className="settings-panel">
            <div className="settings-panel-head">
              <span className="panel-code">02</span>
              <h2>Behavior</h2>
            </div>
            <div className="settings-panel-body">
              <label className="field checkbox">
                <input
                  type="checkbox"
                  checked={settings.notificationsEnabled}
                  onChange={(event) =>
                    setSettings({ ...settings, notificationsEnabled: event.target.checked })
                  }
                />
                <span>Enable desktop notifications</span>
              </label>

              <label className="field">
                <span>Concurrent downloads</span>
                <input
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
              </label>
            </div>
          </section>
        </div>

        <div className="settings-actions">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save settings'}
          </button>
          {saved && <span className="saved-note">Settings saved.</span>}
        </div>
      </form>

      <section
        className="dependencies settings-panel"
        aria-label="Dependencies"
        aria-busy={!dependencies && !dependencyError}
      >
        <div className="settings-panel-head">
          <span className="panel-code">03</span>
          <h2>Dependencies</h2>
        </div>
        {dependencyError && <ErrorAlert error={dependencyError} />}
        {!dependencies && !dependencyError && <p role="status">Checking dependencies…</p>}
        {dependencies && (
          <ul className="dependency-list" aria-live="polite">
            {dependencies.map((dependency) => (
              <li key={dependency.name}>
                <span>{dependencyLabel(dependency.name)}</span>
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
