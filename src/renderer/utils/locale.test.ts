import { describe, expect, it } from 'vitest'
import { getSystemLanguages, primaryLanguageTag } from './locale'

describe('primaryLanguageTag', () => {
  it('returns the lowercase primary subtag', () => {
    expect(primaryLanguageTag('ar-EG')).toBe('ar')
    expect(primaryLanguageTag('EN_us')).toBe('en')
    expect(primaryLanguageTag('')).toBe('')
    expect(primaryLanguageTag(undefined)).toBe('')
  })
})

describe('getSystemLanguages', () => {
  it('returns a non-empty language list', () => {
    expect(getSystemLanguages().length).toBeGreaterThan(0)
  })
})
