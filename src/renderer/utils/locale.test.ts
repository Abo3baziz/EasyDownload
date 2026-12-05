import { describe, expect, it } from 'vitest'
import {
  getSystemLocale,
  isRtlLocale,
  primaryLanguageTag,
  resolveDirection,
  resolveSystemDirection
} from './locale'

describe('primaryLanguageTag', () => {
  it('returns the lowercase primary subtag', () => {
    expect(primaryLanguageTag('ar-EG')).toBe('ar')
    expect(primaryLanguageTag('EN_us')).toBe('en')
    expect(primaryLanguageTag('')).toBe('')
    expect(primaryLanguageTag(undefined)).toBe('')
  })
})

describe('isRtlLocale', () => {
  it('recognises Arabic and other right-to-left languages', () => {
    expect(isRtlLocale('ar-EG')).toBe(true)
    expect(isRtlLocale('he')).toBe(true)
    expect(isRtlLocale('fa-IR')).toBe(true)
    expect(isRtlLocale('ur-PK')).toBe(true)
    expect(isRtlLocale('ckb')).toBe(true)
  })

  it('keeps left-to-right languages and unknown values LTR', () => {
    expect(isRtlLocale('en-US')).toBe(false)
    expect(isRtlLocale('de')).toBe(false)
    expect(isRtlLocale('')).toBe(false)
    expect(isRtlLocale(undefined)).toBe(false)
  })
})

describe('resolveSystemDirection', () => {
  it('follows the first system language', () => {
    expect(resolveSystemDirection(['ar-EG', 'en-US'])).toBe('rtl')
    expect(resolveSystemDirection(['en-US', 'ar-EG'])).toBe('ltr')
    expect(resolveSystemDirection([])).toBe('ltr')
  })
})

describe('resolveDirection', () => {
  it('follows the system for the system preference', () => {
    expect(resolveDirection('system', ['ar'])).toBe('rtl')
  })

  it('keeps manual choices independent of the system language', () => {
    expect(resolveDirection('ltr', ['ar'])).toBe('ltr')
    expect(resolveDirection('rtl', ['en-US'])).toBe('rtl')
  })
})

describe('getSystemLocale', () => {
  it('returns a non-empty locale', () => {
    expect(getSystemLocale().length).toBeGreaterThan(0)
  })
})
