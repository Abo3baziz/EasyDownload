import { describe, expect, it } from 'vitest'
import {
  DICTIONARIES,
  languageDirection,
  languageLocale,
  resolveLanguage,
  translate
} from './index'
import { en } from './en'
import { ar } from './ar'

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort()
}

describe('resolveLanguage', () => {
  it('follows the first system language for the system preference', () => {
    expect(resolveLanguage('system', ['ar-EG', 'en-US'])).toBe('ar')
    expect(resolveLanguage('system', ['ar'])).toBe('ar')
    expect(resolveLanguage('system', ['en-US', 'ar-EG'])).toBe('en')
    expect(resolveLanguage('system', ['de-DE'])).toBe('en')
    expect(resolveLanguage('system', [])).toBe('en')
  })

  it('keeps manual choices independent of the system language', () => {
    expect(resolveLanguage('ar', ['en-US'])).toBe('ar')
    expect(resolveLanguage('en', ['ar-EG'])).toBe('en')
  })
})

describe('language helpers', () => {
  it('maps each language to its locale tag and direction', () => {
    expect(languageLocale('ar')).toBe('ar')
    expect(languageLocale('en')).toBe('en')
    expect(languageDirection('ar')).toBe('rtl')
    expect(languageDirection('en')).toBe('ltr')
  })
})

describe('translate', () => {
  it('returns the catalog value and interpolates named parameters', () => {
    expect(translate('en', 'notification.complete')).toBe('Download complete')
    expect(translate('ar', 'notification.failed')).toBe('فشل التنزيل')
    expect(
      translate('en', 'playlist.progressValue', {
        completed: 2,
        total: 5,
        percent: 40
      })
    ).toBe('2 of 5 videos, 40%')
    expect(
      translate('ar', 'playlist.progressValue', {
        completed: 2,
        total: 5,
        percent: 40
      })
    ).toBe('٢ من ٥ مقاطع، ٤٠%')
    expect(translate('ar', 'header.inQueue', { count: 12 })).toBe('١٢ في قائمة الانتظار')
  })

  it('replaces every occurrence and leaves unknown parameters intact', () => {
    expect(
      translate('en', 'home.playlistStarted', {
        queued: '2 videos queued',
        details: ' (1 already downloaded)'
      })
    ).toBe(
      'Playlist download started: 2 videos queued (1 already downloaded). Track progress on the Downloads page.'
    )
    expect(
      translate('ar', 'home.playlistStarted', {
        queued: 'تمت إضافة 2 مقطع إلى قائمة الانتظار',
        details: ''
      })
    ).toContain('تمت إضافة 2 مقطع')
    expect(translate('en', 'home.playlistStarted', { queued: 'x' })).toContain('{details}')
  })
})

describe('catalogs', () => {
  it('define the same keys', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort())
    expect(Object.keys(DICTIONARIES.ar).sort()).toEqual(Object.keys(DICTIONARIES.en).sort())
  })

  it('leave no empty Arabic value', () => {
    for (const [key, value] of Object.entries(ar)) {
      expect(value.trim(), key).not.toBe('')
    }
  })

  it('keep interpolation parameters identical in both languages', () => {
    for (const [key, value] of Object.entries(en)) {
      const arabic = ar[key as keyof typeof en]
      expect(placeholders(arabic), key).toEqual(placeholders(value))
    }
  })
})
