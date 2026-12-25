import { useRef, useState } from 'react'
import { addCheckin, undoLastCheckin } from '../../db/db'
import { ACTION_TIMEOUT, runAction } from '../../db/connection'
import { useGameData } from '../../db/useGameData'
import {
  computeStreak,
  levelForXp,
  monthDay,
  sumEnergy,
  sumXp,
  todayStr,
  weekdayShort,
} from '../../domain/game'

export default function TodayPage() {
  const { loading, habits, checkins, ledger, meta } = useGameData()
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | null>(null)

  if (loading) return <div className="py-10 text-center text-sm text-slate-400">加载中…</div>

  const today = todayStr()
  const showToast = (msg: string) => {
    setToast(msg)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 1500)
  }

  const todayCheckins = checkins.filter((c) => c.gameDate === today)
  const counts: Record<string, number> = {}
  for (const c of todayCheckins) counts[c.habitId] = (counts[c.habitId] ?? 0) + 1

  const habitEnergy: Record<string, number> = {}
  for (const h of habits) habitEnergy[h.id] = h.energy
  const todayEarned = todayCheckins.reduce((s, c) => s + (habitEnergy[c.habitId] ?? 0), 0)

  const energy = sumEnergy(ledger)
  const xp = sumXp(ledger)
  const lv = levelForXp(xp)
  const streak = computeStreak(
    checkins.map((c) => c.gameDate),
    today,
  )

  const lastBackupRow = meta.find((m) => m.key === 'lastBackupAt')
  const lastBackup = lastBackupRow ? Number(lastBackupRow.value) : null
  const needBackup =
    checkins.length > 0 &&
    (lastBackup === null || Date.now() - lastBackup > 7 * 24 * 3600 * 1000)

  const handleCheck = async (habitId: string) => {
    if (busy) return
    setBusy(true)
    try {
      const result = await runAction(() => addCheckin(habitId), ACTION_TIMEOUT, 'checkin')
      if (!result.ok) return
      const res = result.value
      if (res.ok) showToast(`+${res.energy} 能量`)
      else if (res.reason) showToast(res.reason)
    } finally {
      setBusy(false)
    }
  }

  const handleUndo = async (habitId: string) => {
    if (busy) return
    setBusy(true)
    try {
      const result = await runAction(() => undoLastCheckin(habitId), ACTION_TIMEOUT, 'undo')
      if (!result.ok) return
      const res = result.value
      if (res.ok) showToast(`已撤销 -${res.energy} 能量`)
    } finally {
      setBusy(false)
    }
  }

  const dateLabel = `${monthDay(today)} · 周${weekdayShort(today)}`
  const remaining = lv.next ? lv.need - lv.into : 0

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between px-1">
        <div>
          <div className="text-lg font-bold text-slate-800">今日</div>
          <div className="text-xs text-slate-400">
            {dateLabel} · 今日已得 +{todayEarned} 能量
          </div>
        </div>
        <div className="text-xs text-slate-400">
          Lv.{lv.current.level} {lv.current.name}
        </div>
      </header>

      <section className="rounded-3xl bg-gradient-to-br from-indigo-500 to-violet-500 p-5 text-white shadow-lg shadow-indigo-200">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs text-white/75">当前能量</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-4xl font-bold tabular-nums">{energy}</span>
              <span className="text-sm text-white/75">⚡</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-white/75">连续打卡</div>
            <div className="mt-0.5 text-2xl font-bold tabular-nums">🔥 {streak.current} 天</div>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-white/80">
            <span>
              Lv.{lv.current.level} {lv.current.name}
            </span>
            <span>{lv.next ? `还差 ${remaining} 经验升级` : '已满级'}</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white transition-all"
              style={{ width: `${Math.round(lv.progress * 100)}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-white/70">
            <span>累计经验 {xp}</span>
            {lv.next && (
              <span>
                下一级：Lv.{lv.next.level} {lv.next.name}
              </span>
            )}
          </div>
        </div>
      </section>

      {needBackup && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-700">
          💾 已超过 7 天没备份，去「我的」导出一份 JSON 吧
        </div>
      )}

      <section className="space-y-2">
        {habits
          .filter((h) => h.active)
          .map((h) => {
            const count = counts[h.id] ?? 0
            const done = !h.repeatable && count > 0
            return (
              <div key={h.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-xl">
                  {h.emoji}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-800">{h.name}</div>
                  <div className="text-[11px] text-slate-400">
                    +{h.energy} 能量{h.repeatable ? ' · 可重复' : ''}
                  </div>
                </div>
                {count > 0 && (
                  <span className="text-xs font-semibold text-indigo-500 tabular-nums">×{count}</span>
                )}
                {count > 0 && (
                  <button
                    onClick={() => handleUndo(h.id)}
                    disabled={busy}
                    aria-label="撤销一次"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-400 active:bg-slate-100"
                  >
                    −
                  </button>
                )}
                <button
                  onClick={() => handleCheck(h.id)}
                  disabled={done || busy}
                  className={`h-9 min-w-[60px] rounded-full px-3 text-sm font-semibold transition active:scale-95 ${
                    done
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-indigo-600 text-white shadow-sm shadow-indigo-200'
                  }`}
                >
                  {done ? '✓ 完成' : `+${h.energy}`}
                </button>
              </div>
            )
          })}
      </section>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center">
          <div className="rounded-full bg-slate-800/90 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  )
}
