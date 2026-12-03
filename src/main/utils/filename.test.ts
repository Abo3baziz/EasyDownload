import { describe, expect, it } from 'vitest'
import { sanitizeFilename, sanitizeYtDlpFilename } from './filename'

describe('sanitizeFilename', () => {
  it('leaves clean titles untouched', () => {
    expect(sanitizeFilename('Me at the zoo [jNQXAC9IVRw]')).toBe('Me at the zoo [jNQXAC9IVRw]')
  })

  it.each([
    ['Video: The Movie', 'Video_ The Movie'],
    ['What is this?', 'What is this_'],
    ['a < b > c | d', 'a _ b _ c _ d'],
    ['quote"test', 'quote_test'],
    ['path\\test*star', 'path_test_star']
  ])('replaces Windows-illegal characters: %s -> %s', (input, expected) => {
    expect(sanitizeFilename(input)).toBe(expected)
  })

  it('strips trailing dots and spaces', () => {
    expect(sanitizeFilename('Title...')).toBe('Title')
    expect(sanitizeFilename('Title ')).toBe('Title')
    expect(sanitizeFilename('Title. . ')).toBe('Title')
  })

  it('replaces control characters', () => {
    expect(sanitizeFilename('bad\u0007title')).toBe('bad_title')
  })
})

describe('sanitizeYtDlpFilename', () => {
  it('leaves clean titles untouched', () => {
    expect(sanitizeYtDlpFilename('Me at the zoo')).toBe('Me at the zoo')
  })

  it('uses the full-width replacements yt-dlp writes to disk', () => {
    expect(sanitizeYtDlpFilename('A: B/C * D? E" F< G> H| I \\ J')).toBe(
      'A\uFF1A B\u29F8C \uFF0A D\uFF1F E\uFF02 F\uFF1C G\uFF1E H\uFF5C I \u29F9 J'
    )
  })

  it('replaces newlines with spaces and strips control characters', () => {
    expect(sanitizeYtDlpFilename('line\none\u0007two')).toBe('line onetwo')
  })

  it('turns timestamp colons into underscores like yt-dlp', () => {
    expect(sanitizeYtDlpFilename('Live at 12:34')).toBe('Live at 12_34')
  })
})
