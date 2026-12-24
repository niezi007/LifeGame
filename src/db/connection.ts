import { db, initDB } from './db'

export const DB_RECOVERED_EVENT = 'lg:db-recovered'
/**
 * 页面数据的「刷新信号」：即使数据库连接没断，页面被挂到后台再回来时，
 * liveQuery 订阅也可能已经失效（写入成功但界面不刷新）。收到该事件后
 * useGameData 会重新订阅并读取一次。
 */
export const DATA_REFRESH_EVENT = 'lg:data-refresh'
export const ACTION_TIMEOUT = 3000

export function requestDataRefresh(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DATA_REFRESH_EVENT))
}

export class TimeoutError extends Error {
  constructor(message = '操作超时') {
    super(message)
    this.name = 'TimeoutError'
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError()), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

/** 读一条数据探活；超时或失败都视为连接已不可用 */
export async function pingDB(timeoutMs = 1500): Promise<boolean> {
  try {
    await withTimeout(db.habits.limit(1).toArray(), timeoutMs)
    return true
  } catch {
    return false
  }
}

/** 关闭旧连接并重新打开，重建种子同步 */
export async function recoverDB(): Promise<boolean> {
  try {
    db.close()
  } catch {
    // 连接可能已经损坏，关闭失败也无所谓
  }
  try {
    await withTimeout(initDB(), 5000)
    return true
  } catch {
    return false
  }
}

export type DBHealth = 'ok' | 'recovered' | 'failed'

/** 页面回到前台时调用：健康就直接返回，不健康就自动重连 */
export async function ensureDB(): Promise<DBHealth> {
  if (await pingDB()) return 'ok'
  return (await recoverDB()) ? 'recovered' : 'failed'
}

export function notifyRecovered(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DB_RECOVERED_EVENT))
}

export async function recoverAndNotify(): Promise<boolean> {
  const ok = await recoverDB()
  notifyRecovered()
  requestDataRefresh()
  return ok
}

export type ActionResult<T> = { ok: true; value: T } | { ok: false; error: unknown }

/**
 * 包住一次数据库操作：超时或抛错就自动重连并通知页面重挂，
 * 不自动重试写操作，避免挂起的写入其实已经落库时被重复执行。
 * 成功后主动发一次刷新信号：写入已落库，界面必须重新读一次，
 * 这样即使 liveQuery 订阅在后台冻结后失效，也能立刻看到最新数据。
 */
export async function runAction<T>(
  action: () => Promise<T>,
  timeoutMs = ACTION_TIMEOUT,
): Promise<ActionResult<T>> {
  try {
    const value = await withTimeout(action(), timeoutMs)
    requestDataRefresh()
    return { ok: true, value }
  } catch (error) {
    await recoverAndNotify()
    return { ok: false, error }
  }
}
