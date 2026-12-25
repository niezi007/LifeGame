import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCheckin, db, initDB } from './db'
import {
  ensureDB,
  hardReload,
  pingDB,
  recoverDB,
  runAction,
  takeBootNotice,
  withTimeout,
  DATA_REFRESH_EVENT,
} from './connection'

beforeEach(async () => {
  db.close()
  await db.delete()
  await initDB()
})

describe('db connection resilience', () => {
  it('withTimeout rejects a hanging promise', async () => {
    await expect(withTimeout(new Promise(() => {}), 20)).rejects.toThrow('操作超时')
  })

  it('withTimeout resolves a normal promise', async () => {
    await expect(withTimeout(Promise.resolve(42), 50)).resolves.toBe(42)
  })

  it('pingDB is true on a healthy database', async () => {
    expect(await pingDB()).toBe(true)
  })

  it('ensureDB reports ok when healthy', async () => {
    expect(await ensureDB()).toBe('ok')
  })

  it('recoverDB reopens the database and keeps data', async () => {
    await addCheckin('meditation_10')
    db.close()
    expect(await recoverDB()).toBe(true)
    expect(await pingDB()).toBe(true)
    expect(await db.checkins.count()).toBe(1)
  })

  it('runAction wraps a successful action', async () => {
    const res = await runAction(() => addCheckin('meditation_10'))
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.value.ok).toBe(true)
  })

  it('runAction recovers when the action rejects', async () => {
    const res = await runAction(async () => {
      throw new Error('boom')
    })
    expect(res.ok).toBe(false)
    expect(await pingDB()).toBe(true)
  })

  it('runAction recovers when the action hangs', async () => {
    const res = await runAction(() => new Promise<never>(() => {}), 30)
    expect(res.ok).toBe(false)
    expect(await pingDB()).toBe(true)
  })

  it('runAction asks the UI to refresh after a successful write', async () => {
    const target = new EventTarget()
    let count = 0
    target.addEventListener(DATA_REFRESH_EVENT, () => {
      count += 1
    })
    const g = globalThis as unknown as { window?: unknown }
    const prev = g.window
    g.window = target
    try {
      await runAction(() => addCheckin('meditation_10'))
    } finally {
      g.window = prev
    }
    expect(count).toBe(1)
  })
})

describe('hard reload guard', () => {
  function makeSessionStorage(): Storage {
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

  it('reloads once, then refuses a second reload within the guard window', () => {
    const g = globalThis as unknown as {
      window?: unknown
      location?: unknown
      sessionStorage?: unknown
    }
    const prev = { window: g.window, location: g.location, sessionStorage: g.sessionStorage }
    let reloads = 0
    g.window = {}
    g.location = {
      reload: () => {
        reloads += 1
      },
    }
    g.sessionStorage = makeSessionStorage()
    try {
      expect(hardReload('first', '提示语')).toBe(true)
      expect(reloads).toBe(1)
      expect(hardReload('second')).toBe(false)
      expect(reloads).toBe(1)
      expect(takeBootNotice()).toBe('提示语')
      expect(takeBootNotice()).toBeNull()
    } finally {
      g.window = prev.window
      g.location = prev.location
      g.sessionStorage = prev.sessionStorage
    }
  })
})
