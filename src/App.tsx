import { Component, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { initDB } from './db/db'
import {
  DB_RECOVERED_EVENT,
  ensureDB,
  hardReload,
  recoverDB,
  requestDataRefresh,
  takeBootNotice,
} from './db/connection'
import { diagLog } from './db/diag'
import { todayStr } from './domain/game'
import MePage from './features/me/MePage'
import RewardsPage from './features/rewards/RewardsPage'
import StatsPage from './features/stats/StatsPage'
import TodayPage from './features/today/TodayPage'

type Tab = 'today' | 'stats' | 'rewards' | 'me'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: '今日', icon: '☀️' },
  { key: 'stats', label: '统计', icon: '📊' },
  { key: 'rewards', label: '兑换', icon: '🎁' },
  { key: 'me', label: '我的', icon: '👤' },
]

/** 后台停留超过这个时长，回来时直接整页重载，重建全部状态 */
const LONG_BACKGROUND_MS = 60_000
const TAB_KEY = 'lg:tab'

function readSavedTab(): Tab {
  try {
    const saved = sessionStorage.getItem(TAB_KEY)
    if (saved && TABS.some((t) => t.key === saved)) return saved as Tab
  } catch {
    // ignore
  }
  return 'today'
}

class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  private retry = async () => {
    await recoverDB()
    this.setState({ failed: false })
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <div className="text-sm text-slate-500">页面读取数据出错，需要重新连接本地数据</div>
          <button
            onClick={this.retry}
            className="h-10 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white active:scale-95"
          >
            重新连接
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const [tab, setTabState] = useState<Tab>(readSavedTab)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resumeKey, setResumeKey] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [fatal, setFatal] = useState(false)
  const [fatalHint, setFatalHint] = useState<string | null>(null)
  const lastToday = useRef(todayStr())
  const checking = useRef(false)
  const hiddenAt = useRef<number | null>(null)
  const noticeTimer = useRef<number | null>(null)

  const setTab = useCallback((next: Tab) => {
    setTabState(next)
    try {
      sessionStorage.setItem(TAB_KEY, next)
    } catch {
      // ignore
    }
  }, [])

  const remountPages = useCallback(() => setResumeKey((k) => k + 1), [])

  const showNotice = useCallback((msg: string) => {
    setNotice(msg)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2500)
  }, [])

  useEffect(() => {
    initDB()
      .then(() => setReady(true))
      .catch((e) => setError(String(e)))
  }, [])

  useEffect(() => {
    // 重载前留下的提示语（例如「已刷新页面以恢复数据连接」）
    const bootNotice = takeBootNotice()
    if (bootNotice) showNotice(bootNotice)
  }, [showNotice])

  useEffect(() => {
    const onRecovered = () => {
      // 原地重连可能仍处于「半活」状态：能整页重载就重载，最干净
      if (hardReload('db-recovered', '数据连接异常，已刷新页面恢复')) return
      remountPages()
      setFatal(false)
      setFatalHint(null)
      showNotice('已重新连接本地数据')
    }
    window.addEventListener(DB_RECOVERED_EVENT, onRecovered)
    return () => window.removeEventListener(DB_RECOVERED_EVENT, onRecovered)
  }, [remountPages, showNotice])

  useEffect(() => {
    const check = async (hiddenMs: number) => {
      if (document.visibilityState !== 'visible' || checking.current) return
      checking.current = true
      try {
        const today = todayStr()
        if (today !== lastToday.current) {
          lastToday.current = today
          remountPages()
        }
        diagLog('resume', { hiddenMs })
        // 长时间后台：直接整页重载，重建数据库连接、订阅与 React 状态
        if (hiddenMs >= LONG_BACKGROUND_MS) {
          if (hardReload(`bg-${Math.round(hiddenMs / 1000)}s`, '已刷新页面以恢复数据连接')) return
        }
        // 不管探活结果如何，先让页面重读一次：
        // 连接可能还是好的，但 liveQuery 订阅在后台冻结后已经失效
        requestDataRefresh()
        const health = await ensureDB()
        diagLog('probe', health)
        if (health === 'recovered') {
          // 探活失败说明连接已经不健康，原地重连不足以恢复时直接整页重载
          if (hardReload('probe-recovered', '已刷新页面以恢复数据连接')) return
          remountPages()
          showNotice('已重新连接本地数据')
        } else if (health === 'failed') {
          setFatal(true)
        }
      } finally {
        checking.current = false
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const hiddenMs = hiddenAt.current ? Date.now() - hiddenAt.current : 0
        hiddenAt.current = null
        void check(hiddenMs)
      } else {
        hiddenAt.current = Date.now()
      }
    }
    const onShow = () => void check(0)
    const onFocus = () => void check(0)

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', onShow)
    window.addEventListener('focus', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('focus', onFocus)
    }
  }, [remountPages, showNotice])

  const retryConnect = async () => {
    const ok = await recoverDB()
    if (ok) {
      setFatal(false)
      setFatalHint(null)
      remountPages()
    } else {
      setFatalHint('仍然没有响应，请关闭页面重新打开')
    }
  }

  if (error) {
    return <div className="p-6 text-center text-sm text-rose-600">初始化失败：{error}</div>
  }
  if (!ready) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">加载中…</div>
  }
  if (fatal) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-sm text-slate-600">本地数据暂时没有响应</div>
        <button
          onClick={retryConnect}
          className="h-10 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white active:scale-95"
        >
          重新连接
        </button>
        {fatalHint && <div className="text-xs text-slate-400">{fatalHint}</div>}
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-screen max-w-[480px] bg-slate-100 pb-24">
      {notice && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center">
          <div className="rounded-full bg-slate-800/90 px-4 py-1.5 text-xs text-white shadow-lg">{notice}</div>
        </div>
      )}
      <main className="px-4 pt-4" key={resumeKey}>
        <PageErrorBoundary>
          {tab === 'today' && <TodayPage />}
          {tab === 'stats' && <StatsPage />}
          {tab === 'rewards' && <RewardsPage />}
          {tab === 'me' && <MePage />}
        </PageErrorBoundary>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div
          className="mx-auto grid max-w-[480px] grid-cols-4"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${
                tab === t.key ? 'font-semibold text-indigo-600' : 'text-slate-400'
              }`}
            >
              <span className="text-lg leading-none">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
