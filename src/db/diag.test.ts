import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearDiagLog, diagLog, formatDiagTime, readDiagLog } from './diag'

function makeStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => {
      map.delete(k)
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v))
    },
  }
}

const g = globalThis as unknown as { localStorage?: unknown }
let prev: unknown

beforeEach(() => {
  prev = g.localStorage
  g.localStorage = makeStorage()
})

afterEach(() => {
  g.localStorage = prev
})

describe('diag log', () => {
  it('appends entries in order and reads them back', () => {
    diagLog('boot', 'build-1')
    diagLog('resume', { hiddenMs: 120000 })
    const list = readDiagLog()
    expect(list).toHaveLength(2)
    expect(list[0].tag).toBe('boot')
    expect(list[0].detail).toBe('build-1')
    expect(list[1].detail).toBe('{"hiddenMs":120000}')
  })

  it('serializes Error details', () => {
    diagLog('checkin-fail', new Error('boom'))
    expect(readDiagLog()[0].detail).toBe('Error: boom')
  })

  it('caps the buffer at 120 entries', () => {
    for (let i = 0; i < 150; i += 1) diagLog(`e${i}`)
    const list = readDiagLog()
    expect(list).toHaveLength(120)
    expect(list[0].tag).toBe('e30')
    expect(list[119].tag).toBe('e149')
  })

  it('clear removes everything', () => {
    diagLog('a')
    clearDiagLog()
    expect(readDiagLog()).toHaveLength(0)
  })

  it('does nothing when localStorage is unavailable', () => {
    g.localStorage = undefined
    expect(() => diagLog('x')).not.toThrow()
    expect(readDiagLog()).toEqual([])
  })

  it('formats time with padded month/day/hours', () => {
    const t = new Date(2026, 11, 25, 9, 5, 3).getTime()
    expect(formatDiagTime(t)).toBe('12-25 09:05:03')
  })
})
