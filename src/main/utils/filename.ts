const WINDOWS_ILLEGAL_CHARACTERS = /[<>:"|?*\\/\u0000-\u001f]/g
const WINDOWS_TRAILING_CHARACTERS = /[. ]+$/g

export function sanitizeFilename(value: string): string {
  return value.replace(WINDOWS_ILLEGAL_CHARACTERS, '_').replace(WINDOWS_TRAILING_CHARACTERS, '')
}

const YTDLP_FILENAME_REPLACEMENTS: Record<string, string> = {
  '"': '\uFF02',
  '*': '\uFF0A',
  ':': '\uFF1A',
  '<': '\uFF1C',
  '>': '\uFF1E',
  '?': '\uFF1F',
  '|': '\uFF5C',
  '/': '\u29F8',
  '\\': '\u29F9'
}

/**
 * Mirrors yt-dlp's default (non-restricted) filename sanitization on Windows:
 * illegal characters are replaced with full-width look-alikes, newlines become
 * spaces, and control characters are removed.
 */
export function sanitizeYtDlpFilename(value: string): string {
  return value
    .replace(/\r?\n/g, ' ')
    .replace(/\d+(?::\d+)+/g, (timestamp) => timestamp.replace(/:/g, '_'))
    .replace(/["*:<>?|/\\]/g, (character) => YTDLP_FILENAME_REPLACEMENTS[character] ?? character)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(WINDOWS_TRAILING_CHARACTERS, '')
}
