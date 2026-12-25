import { useRef, useState } from 'react'
import { fulfillRedemption, redeemReward } from '../../db/db'
import { ACTION_TIMEOUT, runAction } from '../../db/connection'
import { useGameData } from '../../db/useGameData'
import { REWARD_CATEGORY_LABEL } from '../../domain/constants'
import { sumEnergy } from '../../domain/game'
import type { Reward } from '../../domain/types'

export default function RewardsPage() {
  const { loading, ledger, rewards, redemptions } = useGameData()
  const [confirm, setConfirm] = useState<Reward | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<number | null>(null)

  if (loading) return <div className="py-10 text-center text-sm text-slate-400">加载中…</div>

  const showToast = (msg: string) => {
    setToast(msg)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 1600)
  }

  const balance = sumEnergy(ledger)
  const activeRewards = rewards.filter((r) => r.active)
  const groups: { key: string; label: string; items: Reward[] }[] = [
    { key: 'experience', label: REWARD_CATEGORY_LABEL.experience, items: activeRewards.filter((r) => r.category === 'experience') },
    { key: 'spend', label: REWARD_CATEGORY_LABEL.spend, items: activeRewards.filter((r) => r.category === 'spend') },
  ]

  const doRedeem = async (reward: Reward) => {
    setConfirm(null)
    const result = await runAction(() => redeemReward(reward.id), ACTION_TIMEOUT, 'redeem')
    if (!result.ok) return
    const res = result.value
    if (res.ok) showToast(`已兑换「${reward.name}」-${reward.cost} 能量`)
    else if (res.reason) showToast(res.reason)
  }

  const doFulfill = async (id: string) => {
    await runAction(() => fulfillRedemption(id), ACTION_TIMEOUT, 'fulfill')
  }

  const history = [...redemptions].sort((a, b) => b.redeemedAt - a.redeemedAt)

  const fmtDate = (ts: number) => {
    const d = new Date(ts)
    return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between px-1">
        <div className="text-lg font-bold text-slate-800">兑换</div>
        <div className="text-xs text-slate-400">攒能量，换奖励</div>
      </header>

      <section className="rounded-3xl bg-gradient-to-br from-amber-400 to-orange-400 p-5 text-white shadow-lg shadow-amber-200">
        <div className="text-xs text-white/80">可用能量</div>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-4xl font-bold tabular-nums">{balance}</span>
          <span className="text-sm text-white/80">⚡</span>
        </div>
        <div className="mt-1 text-[11px] text-white/75">兑换只扣能量余额，不影响经验和等级</div>
      </section>

      {groups.map((g) => (
        <section key={g.key}>
          <div className="mb-2 px-1 text-xs font-semibold text-slate-400">{g.label}</div>
          <div className="space-y-2">
            {g.items.map((r) => {
              const affordable = balance >= r.cost
              return (
                <div key={r.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-xl">
                    {g.key === 'spend' ? '🍽️' : '🎬'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-800">{r.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {r.cost} 能量{!affordable ? ` · 还差 ${r.cost - balance}` : ''}
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirm(r)}
                    disabled={!affordable}
                    className={`h-9 rounded-full px-4 text-sm font-semibold transition active:scale-95 ${
                      affordable
                        ? 'bg-amber-500 text-white shadow-sm shadow-amber-200'
                        : 'bg-slate-100 text-slate-300'
                    }`}
                  >
                    兑换
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      ))}

      <section>
        <div className="mb-2 px-1 text-xs font-semibold text-slate-400">兑换记录</div>
        {history.length === 0 ? (
          <div className="rounded-2xl bg-white p-4 text-center text-xs text-slate-400 shadow-sm">
            还没有兑换记录
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-800">{r.rewardName}</div>
                  <div className="text-[11px] text-slate-400">
                    {fmtDate(r.redeemedAt)} · -{r.cost} 能量
                  </div>
                </div>
                {r.fulfilledAt ? (
                  <span className="text-xs font-semibold text-emerald-600">✓ 已兑现</span>
                ) : (
                  <button
                    onClick={() => doFulfill(r.id)}
                    className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 active:scale-95"
                  >
                    标记已兑现
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {confirm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 px-6" onClick={() => setConfirm(null)}>
          <div className="w-full max-w-[320px] rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-base font-bold text-slate-800">兑换「{confirm.name}」？</div>
            <div className="mt-1.5 text-sm text-slate-500">
              将扣除 <span className="font-semibold text-amber-600">{confirm.cost} 能量</span>，兑换后余额 {balance - confirm.cost}。
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => setConfirm(null)} className="h-10 rounded-full bg-slate-100 text-sm font-semibold text-slate-600 active:bg-slate-200">
                再想想
              </button>
              <button onClick={() => doRedeem(confirm)} className="h-10 rounded-full bg-amber-500 text-sm font-semibold text-white active:bg-amber-600">
                确认兑换
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center">
          <div className="rounded-full bg-slate-800/90 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  )
}
