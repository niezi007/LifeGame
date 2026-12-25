import { db, initDB } from './db'
import { diagLog } from './diag'

export const DB_RECOVERED_EVENT = 'lg:db-recovered'
/**
 * 页面数据的「刷新信号」：即使数据库连接没断，页面被挂到后台再回来时，
 * liveQuery 订阅也可能已经失效（写入成功但界面不刷新）。收到该事件后
 * useGameData 会重新订阅并读取一次。
 */
export const DATA_REFRESH_EVENT = 'lg:data-refresh'
export const ACTION_TIMEOUT = 3000

const RELOAD_GUARD_KEY = 'lg:reload-at'
const BOOT_NOTICE_KEY = 'lg:boot-notice'
const RELOAD_MIN_GAP = 15000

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

function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`
  return String(error)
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
    diagLog('recover-ok')
    return true
  } catch (err) {
    diagLog('recover-fail', err)
    return false
  }
}

/**
 * 整页重载：重建 React 状态、Dexie 连接、liveQuery 订阅。
 * 手机上（尤其安卓 WebView）从后台冻结回来时，IndexedDB 连接和订阅可能处于
 * 「半活」状态——能写进去、界面却不刷新，原地重连也救不回来；重载是唯一可靠的重置。
 * 带 15 秒防循环保护：短时间内刚重载过就返回 false，由调用方退回原地重连。
 */
export function hardReload(reason: string, notice?: string): boolean {
  diagLog('hard-reload', reason)
  if (typeof window === 'undefined' || typeof location === 'undefined') return false
  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) ?? '0')
    if (Date.now() - last < RELOAD_MIN_GAP) {
      diagLog('hard-reload-skipped', 'too-soon')
      return false
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()))
    if (notice) sessionStorage.setItem(BOOT_NOTICE_KEY, notice)
  } catch {
    // sessionStorage 不可用时照样重载
  }
  location.reload()
  return true
}

/** 重载前写入的提示语，启动时读一次并清除 */
export function takeBootNotice(): string | null {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const v = sessionStorage.getItem(BOOT_NOTICE_KEY)
    if (v) sessionStorage.removeItem(BOOT_NOTICE_KEY)
    return v
  } catch {
    return null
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
  label = 'action',
): Promise<ActionResult<T>> {
  const started = Date.now()
  try {
    const value = await withTimeout(action(), timeoutMs)
    diagLog(`${label}-ok`, { ms: Date.now() - started })
    requestDataRefresh()
    return { ok: true, value }
  } catch (error) {
    diagLog(`${label}-fail`, { ms: Date.now() - started, error: describeError(error) })
    await recoverAndNotify()
    return { ok: false, error }
  }
}
