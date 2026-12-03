import type { Conversion } from '../../shared/types/conversion'

export interface ConversionBroadcastThrottle {
  shouldSend(conversion: Conversion): boolean
}

export function createConversionBroadcastThrottle(
  minIntervalMs: number,
  now: () => number = Date.now
): ConversionBroadcastThrottle {
  const lastSentAt = new Map<string, number>()

  return {
    shouldSend(conversion: Conversion): boolean {
      if (conversion.status !== 'running') {
        lastSentAt.delete(conversion.id)
        return true
      }
      const timestamp = now()
      const last = lastSentAt.get(conversion.id)
      if (last !== undefined && timestamp - last < minIntervalMs) {
        return false
      }
      lastSentAt.set(conversion.id, timestamp)
      return true
    }
  }
}
