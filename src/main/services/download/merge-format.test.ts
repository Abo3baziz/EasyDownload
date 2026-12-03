import { describe, expect, it } from 'vitest'
import type { YtDlpFormat, YtDlpMedia } from '../ytdlp/types'
import { resolveMergeContainer, selectMergeSource } from './merge-format'

function format(formatId: string, overrides: Partial<YtDlpFormat>): YtDlpFormat {
  return {
    format_id: formatId,
    url: `https://example.com/${formatId}`,
    ...overrides
  }
}

function media(...formats: YtDlpFormat[]): YtDlpMedia {
  return { id: 'v1', title: 'Video', formats }
}

const webmVideo = format('248', {
  ext: 'webm',
  height: 1080,
  vcodec: 'vp9',
  acodec: 'none'
})
const opus = format('251', { ext: 'webm', vcodec: 'none', acodec: 'opus', abr: 160 })
const m4a = format('140', { ext: 'm4a', vcodec: 'none', acodec: 'mp4a.40.2', abr: 128 })
const mp4Video = format('137', {
  ext: 'mp4',
  height: 1080,
  vcodec: 'avc1.640028',
  acodec: 'none'
})
const mkvVideo = format('999', { ext: 'mkv', height: 1080, vcodec: 'vp9', acodec: 'none' })

describe('selectMergeSource', () => {
  it('pairs a WebM video with WebM/Opus audio and a WebM container', () => {
    expect(selectMergeSource(media(webmVideo, opus, m4a), webmVideo)).toEqual({
      audioFormatId: '251',
      outputFormat: 'webm'
    })
  })

  it('prefers compatible WebM audio even when M4A has a higher bitrate', () => {
    const highBitrateM4a = { ...m4a, abr: 320 }
    expect(selectMergeSource(media(webmVideo, opus, highBitrateM4a), webmVideo)).toEqual({
      audioFormatId: '251',
      outputFormat: 'webm'
    })
  })

  it('falls back to Matroska when only incompatible audio exists', () => {
    expect(selectMergeSource(media(webmVideo, m4a), webmVideo)).toEqual({
      audioFormatId: '140',
      outputFormat: 'mkv'
    })
  })

  it('keeps MP4 video with M4A audio in an MP4 container', () => {
    expect(selectMergeSource(media(mp4Video, m4a), mp4Video)).toEqual({
      audioFormatId: '140',
      outputFormat: 'mp4'
    })
  })

  it('uses Matroska for mixed MP4 video and Opus audio', () => {
    expect(selectMergeSource(media(mp4Video, opus, m4a), mp4Video)).toEqual({
      audioFormatId: '140',
      outputFormat: 'mp4'
    })
    expect(selectMergeSource(media(mp4Video, opus), mp4Video)).toEqual({
      audioFormatId: '251',
      outputFormat: 'mkv'
    })
  })

  it('uses Matroska for Matroska video', () => {
    expect(selectMergeSource(media(mkvVideo, opus), mkvVideo)).toEqual({
      audioFormatId: '251',
      outputFormat: 'mkv'
    })
  })

  it('falls back to tbr and size when bitrate metadata is missing', () => {
    const low = format('250', { ext: 'webm', vcodec: 'none', acodec: 'opus', tbr: 128 })
    const high = format('251', { ext: 'webm', vcodec: 'none', acodec: 'opus', tbr: 160 })
    expect(selectMergeSource(media(webmVideo, low, high), webmVideo).audioFormatId).toBe('251')

    const largerButLowerId = format('250', {
      ext: 'webm',
      vcodec: 'none',
      acodec: 'opus',
      filesize: 2_000
    })
    const smallerButHigherId = format('251', {
      ext: 'webm',
      vcodec: 'none',
      acodec: 'opus',
      filesize: 1_000
    })
    expect(
      selectMergeSource(media(webmVideo, largerButLowerId, smallerButHigherId), webmVideo)
        .audioFormatId
    ).toBe('250')
  })

  it('ignores a chosen audio stream without an id', () => {
    const anonymous = format('', { ext: 'webm', vcodec: 'none', acodec: 'opus' })
    expect(selectMergeSource(media(webmVideo, anonymous), webmVideo)).toEqual({
      audioFormatId: undefined,
      outputFormat: 'webm'
    })
  })

  it('ignores video formats and formats without URLs', () => {
    const noUrl = { ...opus, url: null }
    expect(selectMergeSource(media(mp4Video, noUrl), mp4Video)).toEqual({
      audioFormatId: undefined,
      outputFormat: 'mp4'
    })
  })
})

describe('resolveMergeContainer', () => {
  it('uses WebM for VP9 and Opus streams', () => {
    expect(resolveMergeContainer(webmVideo, opus)).toBe('webm')
  })

  it('uses Matroska when the video or audio container is unknown', () => {
    expect(resolveMergeContainer(webmVideo, m4a)).toBe('mkv')
    expect(resolveMergeContainer(mkvVideo, opus)).toBe('mkv')
  })
})
