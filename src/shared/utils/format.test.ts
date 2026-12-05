import { describe, expect, it } from 'vitest'
import { formatBytes, formatDate, formatDuration } from './format'

describe('formatDuration', () => {
  it('formats seconds as mm:ss', () => {
    expect(formatDuration(45)).toBe('00:45')
    expect(formatDuration(125)).toBe('02:05')
  })

  it('formats hours as h:mm:ss', () => {
    expect(formatDuration(3661)).toBe('1:01:01')
  })

  it('returns an empty string for missing or invalid values', () => {
    expect(formatDuration()).toBe('')
    expect(formatDuration(null)).toBe('')
    expect(formatDuration(Number.NaN)).toBe('')
    expect(formatDuration(-1)).toBe('')
  })
})

describe('formatBytes', () => {
  it('formats byte values with the appropriate unit', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(10 * 1024 * 1024)).toBe('10 MB')
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe('2 GB')
  })

  it('returns an empty string for missing or invalid values', () => {
    expect(formatBytes()).toBe('')
    expect(formatBytes(null)).toBe('')
    expect(formatBytes(Number.NaN)).toBe('')
    expect(formatBytes(-5)).toBe('')
  })
})

describe('formatDate', () => {
  it('formats the local calendar date as YYYY-MM-DD', () => {
    expect(formatDate(new Date(2026, 7, 12, 23, 30).getTime())).toBe('2026-08-12')
  })

  it('uses the active locale when one is provided', () => {
    const timestamp = new Date(2026, 7, 12, 12, 0).getTime()
    expect(formatDate(timestamp, 'de-DE')).toBe('12.08.2026')
    expect(formatDate(timestamp, 'ar-EG')).toMatch(/[\u0600-\u06FF]/)
  })

  it('returns an empty string for missing or invalid values', () => {
    expect(formatDate()).toBe('')
    expect(formatDate(null)).toBe('')
    expect(formatDate(Number.NaN)).toBe('')
    expect(formatDate(Number.POSITIVE_INFINITY)).toBe('')
    expect(formatDate(Number.MAX_VALUE)).toBe('')
    expect(formatDate(-1)).toBe('')
  })
})
