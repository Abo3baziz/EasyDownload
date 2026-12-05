/**
 * Returns the lowercase primary subtag of a BCP 47 language tag, or an empty
 * string when no usable tag is available.
 */
export function primaryLanguageTag(locale: string | null | undefined): string {
  if (!locale) {
    return ''
  }
  return locale.trim().toLowerCase().split(/[-_]/)[0] ?? ''
}

/**
 * Reads the operating system languages exposed by the browser. The interface
 * language preference resolves these through the shared `resolveLanguage`.
 */
export function getSystemLanguages(): string[] {
  if (typeof navigator === 'undefined') {
    return []
  }
  const languages = Array.isArray(navigator.languages) ? [...navigator.languages] : []
  if (navigator.language) {
    languages.push(navigator.language)
  }
  return languages.filter((locale) => primaryLanguageTag(locale) !== '')
}
