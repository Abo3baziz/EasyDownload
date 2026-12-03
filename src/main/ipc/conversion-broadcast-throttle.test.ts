import { describe, expect, it } from 'vitest'
import type { Conversion } from '../../shared/types/conversion'
import { createConversionBroadcastThrottle } from './conversion-broadcast-throttle'

function conversion(status: Conversion['status'], id = 'cv-1'): Conversion {
  return {
    id,
    type: 'convert',
    input: 'C:\\Downloads\\video.mp4',
    output: 'C:\\Downloads\\video.mkv',
    status,
    progress: { processedMs: 500 },
    createdAt: 0,
    updatedAt: 0
  }
}

describe('createConversionBroadcastThrottle', () => {
  it('throttles running progress per conversion', () => {
    let time = 1_000
    const throttle = createConversionBroadcastThrottle(200, () => time)

    expect(throttle.shouldSend(conversion('running'))).toBe(true)
    time += 100
    expect(throttle.shouldSend(conversion('running'))).toBe(false)
    expect(throttle.shouldSend(conversion('running', 'cv-2'))).toBe(true)
    time += 150
    expect(throttle.shouldSend(conversion('running'))).toBe(true)
  })

  it('always sends status transitions and resets the interval', () => {
    let time = 1_000
    const throttle = createConversionBroadcastThrottle(200, () => time)
    expect(throttle.shouldSend(conversion('running'))).toBe(true)
    time += 10

    for (const status of ['queued', 'completed', 'failed', 'cancelled'] as const) {
      expect(throttle.shouldSend(conversion(status))).toBe(true)
    }
    expect(throttle.shouldSend(conversion('running'))).toBe(true)
  })
})
