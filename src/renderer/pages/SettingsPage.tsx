import { useEffect, useState } from 'react'
import type { DependencyStatus } from '../../shared/types/dependencies'
import type { AppError } from '../../shared/types/errors'
import { DEFAULT_SETTINGS } from '../../shared/constants/defaults'
import type {
  AppSettings,
  DirectionPreference,
  LanguagePreference,
  ThemePreference
} from '../../shared/types/settings'
import { proxySettingsErrorCode } from '../../shared/utils/proxy'
import type { ProxyValidationError } from '../../shared/utils/proxy'
import type { TranslationKey } from '../../shared/i18n'
import { ErrorAlert } from '../components/ErrorAlert'
import { useMediaDownloader } from '../hooks/useMediaDownloader'
import { usePreferences } from '../state/preferencesState'

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference
  labelKey: TranslationKey
  hintKey: TranslationKey
}> = [
  { value: 'system', labelKey: 'settings.themeSystem', hintKey: 'settings.themeSystemHint' },
  { value: 'light', labelKey: 'settings.themeLight', hintKey: 'settings.themeLightHint' },
  { value: 'dark', labelKey: 'settings.themeDark', hintKey: 'settings.themeDarkHint' }
]

const LANGUAGE_OPTIONS: ReadonlyArray<{
  value: LanguagePreference
  labelKey: TranslationKey
  hintKey: TranslationKey
}> = [
  {
    value: 'system',
    labelKey: 'settings.languageSystem',
    hintKey: 'settings.languageSystemHint'
  },
  {
    value: 'en',
    labelKey: 'settings.languageEnglish',
    hintKey: 'settings.languageEnglishHint'
  },
  {
    value: 'ar',
    labelKey: 'settings.languageArabic',
    hintKey: 'settings.languageArabicHint'
  }
]

const DIRECTION_OPTIONS: ReadonlyArray<{
  value: DirectionPreference
  labelKey: TranslationKey
  hintKey: TranslationKey
}> = [
  {
    value: 'system',
    labelKey: 'settings.languageSystem',
    hintKey: 'settings.directionSystemHint'
  },
  {
    value: 'ltr',
    labelKey: 'settings.directionLtr',
    hintKey: 'settings.directionLtrHint'
  },
  {
    value: 'rtl',
    labelKey: 'settings.directionRtl',
    hintKey: 'settings.directionRtlHint'
  }
]

const PROXY_ERROR_KEYS: Record<ProxyValidationError, TranslationKey> = {
  required: 'settings.proxyErrorRequired',
  format: 'settings.proxyErrorFormat',
  credentials: 'settings.proxyErrorCredentials',
  username: 'settings.proxyErrorUsername'
}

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
  const { t, applyPreferences } = usePreferences()
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [dependencies, setDependencies] = useState<DependencyStatus[] | null>(null)
  const [dependencyError, setDependencyError] = useState<AppError | null>(null)
  const [loadError, setLoadError] = useState<AppError | null>(null)
  const [saveError, setSaveError] = useState<AppError | null>(null)
  const [proxyError, setProxyError] = useState<ProxyValidationError | null>(null)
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
    const proxyCode = proxySettingsErrorCode(settings.proxy)
    if (proxyCode) {
      setSaved(false)
      setSaveError(null)
      setProxyError(proxyCode)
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
        applyPreferences({
          theme: result.data.theme,
          language: result.data.language,
          direction: result.data.direction
        })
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
          <p className="page-eyebrow">{t('settings.pageEyebrow')}</p>
          <h1>{t('section.settings')}</h1>
        </header>
        <ErrorAlert error={loadError} />
      </section>
    )
  }

  if (!settings) {
    return (
      <section className="page">
        <header className="page-heading">
          <p className="page-eyebrow">{t('settings.pageEyebrow')}</p>
          <h1>{t('section.settings')}</h1>
        </header>
        <p className="loading-note">{t('settings.loading')}</p>
      </section>
    )
  }

  return (
    <section className="page page-settings">
      <header className="page-heading">
        <p className="page-eyebrow">{t('settings.pageEyebrow')}</p>
        <h1>{t('section.settings')}</h1>
        <p className="page-lede">{t('settings.lede')}</p>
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
            <h2 id="settings-appearance-heading">{t('settings.appearanceHeading')}</h2>
            <p>{t('settings.appearanceDescription')}</p>
          </div>
          <div className="theme-options" role="radiogroup" aria-label={t('settings.themeGroup')}>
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
                  aria-label={t(option.labelKey)}
                  onChange={() => setSettings({ ...settings, theme: option.value })}
                />
                <span className="theme-option-copy">
                  <span className="theme-option-label">{t(option.labelKey)}</span>
                  <span className="theme-option-hint">{t(option.hintKey)}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="field">
            <span id="settings-language-label">{t('settings.languageHeading')}</span>
            <div
              className="theme-options"
              role="radiogroup"
              aria-labelledby="settings-language-label"
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={
                    settings.language === option.value ? 'theme-option selected' : 'theme-option'
                  }
                >
                  <input
                    type="radio"
                    name="language"
                    value={option.value}
                    checked={settings.language === option.value}
                    aria-label={t(option.labelKey)}
                    onChange={() => setSettings({ ...settings, language: option.value })}
                  />
                  <span className="theme-option-copy">
                    <span className="theme-option-label">{t(option.labelKey)}</span>
                    <span className="theme-option-hint">{t(option.hintKey)}</span>
                  </span>
                </label>
              ))}
            </div>
            <span className="field-hint">{t('settings.languageHint')}</span>
          </div>
          <div className="field settings-direction">
            <span id="settings-direction-label">{t('settings.directionHeading')}</span>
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
                    aria-label={t(option.labelKey)}
                    onChange={() => setSettings({ ...settings, direction: option.value })}
                  />
                  <span className="theme-option-copy">
                    <span className="theme-option-label">{t(option.labelKey)}</span>
                    <span className="theme-option-hint">{t(option.hintKey)}</span>
                  </span>
                </label>
              ))}
            </div>
            <span className="field-hint">{t('settings.directionHint')}</span>
          </div>
          <p className="field-hint">{t('settings.appliedWhenSaved')}</p>
        </section>

        <section className="settings-panel" aria-labelledby="settings-downloads-heading">
          <div className="settings-panel-heading">
            <h2 id="settings-downloads-heading">{t('settings.downloadsHeading')}</h2>
            <p>{t('settings.downloadsDescription')}</p>
          </div>
          <label className="field">
            <span>{t('settings.downloadDirectory')}</span>
            <div className="directory-row">
              <input
                type="text"
                value={settings.downloadDirectory}
                readOnly
                aria-label={t('settings.downloadDirectory')}
              />
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => void handleChooseDirectory()}
              >
                {t('settings.choose')}
              </button>
            </div>
            <span className="field-hint">{t('settings.directoryHint')}</span>
          </label>
        </section>

        <section className="settings-panel" aria-labelledby="settings-proxy-heading">
          <div className="settings-panel-heading">
            <h2 id="settings-proxy-heading">{t('settings.proxyHeading')}</h2>
            <p>{t('settings.proxyDescription')}</p>
          </div>

          <label className="field checkbox-row">
            <input
              type="checkbox"
              checked={settings.proxy.enabled}
              aria-label={t('settings.useProxy')}
              onChange={(event) => updateProxy({ enabled: event.target.checked })}
            />
            <span>{t('settings.useProxy')}</span>
            <span className="field-hint">{t('settings.useProxyHint')}</span>
          </label>

          <label className="field">
            <span>{t('settings.proxyUrl')}</span>
            <input
              type="url"
              value={settings.proxy.url}
              placeholder="http://127.0.0.1:8080"
              aria-label={t('settings.proxyUrl')}
              aria-invalid={proxyError ? true : undefined}
              disabled={!settings.proxy.enabled}
              spellCheck={false}
              onChange={(event) => updateProxy({ url: event.target.value })}
            />
            <span className="field-hint">{t('settings.proxyUrlHint')}</span>
          </label>

          <div className="proxy-credentials">
            <label className="field">
              <span>{t('settings.username')}</span>
              <input
                type="text"
                value={settings.proxy.username}
                autoComplete="off"
                aria-label={t('settings.proxyUsername')}
                aria-invalid={proxyError ? true : undefined}
                disabled={!settings.proxy.enabled}
                spellCheck={false}
                onChange={(event) => updateProxy({ username: event.target.value })}
              />
            </label>
            <label className="field">
              <span>{t('settings.password')}</span>
              <input
                type="password"
                value={settings.proxy.password}
                autoComplete="off"
                aria-label={t('settings.proxyPassword')}
                disabled={!settings.proxy.enabled}
                onChange={(event) => updateProxy({ password: event.target.value })}
              />
            </label>
          </div>
          <span className="field-hint">{t('settings.proxyAuthHint')}</span>

          {proxyError && (
            <p className="field-error" role="alert">
              {t(PROXY_ERROR_KEYS[proxyError])}
            </p>
          )}
        </section>

        <section className="settings-panel" aria-labelledby="settings-behaviour-heading">
          <div className="settings-panel-heading">
            <h2 id="settings-behaviour-heading">{t('settings.behaviourHeading')}</h2>
            <p>{t('settings.behaviourDescription')}</p>
          </div>

          <label className="field checkbox-row">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              aria-label={t('settings.notifications')}
              onChange={(event) =>
                setSettings({ ...settings, notificationsEnabled: event.target.checked })
              }
            />
            <span>{t('settings.notifications')}</span>
            <span className="field-hint">{t('settings.notificationsHint')}</span>
          </label>

          <label className="field">
            <span>{t('settings.concurrentDownloads')}</span>
            <input
              className="number-input"
              type="number"
              min={DEFAULT_SETTINGS.minConcurrencyLimit}
              max={DEFAULT_SETTINGS.maxConcurrencyLimit}
              value={settings.concurrencyLimit}
              aria-label={t('settings.concurrentDownloads')}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  concurrencyLimit: parseConcurrencyLimit(event.target.value)
                })
              }
            />
            <span className="field-hint">
              {t('settings.concurrencyHint', {
                min: DEFAULT_SETTINGS.minConcurrencyLimit,
                max: DEFAULT_SETTINGS.maxConcurrencyLimit
              })}
            </span>
          </label>
        </section>

        <div className="settings-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? t('settings.saving') : t('settings.save')}
          </button>
          {saved && (
            <span className="saved-note" role="status">
              {t('settings.saved')}
            </span>
          )}
        </div>
      </form>

      <section
        className="settings-panel dependencies"
        aria-label={t('settings.dependenciesAria')}
        aria-busy={!dependencies && !dependencyError}
      >
        <div className="settings-panel-heading">
          <h2>{t('settings.dependenciesHeading')}</h2>
          <p>{t('settings.dependenciesDescription')}</p>
        </div>
        {dependencyError && <ErrorAlert error={dependencyError} />}
        {!dependencies && !dependencyError && (
          <p role="status" className="loading-note">
            {t('settings.checkingDependencies')}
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
                  {dependency.available
                    ? (dependency.version ?? t('settings.available'))
                    : t('settings.notAvailable')}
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
