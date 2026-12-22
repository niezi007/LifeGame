import { useEffect, useState } from 'react'
import { initDB } from './db/db'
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

export default function App() {
  const [tab, setTab] = useState<Tab>('today')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    initDB()
      .then(() => setReady(true))
      .catch((e) => setError(String(e)))
  }, [])

  if (error) {
    return <div className="p-6 text-center text-sm text-rose-600">初始化失败：{error}</div>
  }
  if (!ready) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">加载中…</div>
  }

  return (
    <div className="mx-auto min-h-screen max-w-[480px] bg-slate-100 pb-24">
      <main className="px-4 pt-4">
        {tab === 'today' && <TodayPage />}
        {tab === 'stats' && <StatsPage />}
        {tab === 'rewards' && <RewardsPage />}
        {tab === 'me' && <MePage />}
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
