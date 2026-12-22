import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useGameData } from '../../db/useGameData'
import {
  dateAdd,
  monthDay,
  positiveByDate,
  todayStr,
  weekRange,
  weekdayShort,
} from '../../domain/game'

export default function StatsPage() {
  const { loading, habits, checkins, ledger, redemptions } = useGameData()
  const [anchor, setAnchor] = useState(todayStr())

  if (loading) return <div className="py-10 text-center text-sm text-slate-400">加载中…</div>

  const today = todayStr()
  const week = weekRange(anchor)
  const inRange = (d: string, start: string, end: string) => d >= start && d <= end

  const weekLedger = ledger.filter((e) => inRange(e.gameDate, week.start, week.end))
  const weekCheckins = checkins.filter((c) => inRange(c.gameDate, week.start, week.end))
  const earned = weekLedger.filter((e) => e.delta > 0).reduce((s, e) => s + e.delta, 0)
  const spent = weekLedger.filter((e) => e.delta < 0).reduce((s, e) => s + e.delta, 0)
  const net = earned + spent
  const checkinCount = weekCheckins.length
  const activeDays = new Set(weekCheckins.map((c) => c.gameDate)).size

  const lastWeek = weekRange(dateAdd(week.start, -7))
  const lastLedger = ledger.filter((e) => inRange(e.gameDate, lastWeek.start, lastWeek.end))
  const lastCheckins = checkins.filter((c) => inRange(c.gameDate, lastWeek.start, lastWeek.end))
  const lastEarned = lastLedger.filter((e) => e.delta > 0).reduce((s, e) => s + e.delta, 0)
  const lastCount = lastCheckins.length
  const lastActive = new Set(lastCheckins.map((c) => c.gameDate)).size

  const posByDate = positiveByDate(ledger)
  const dailyData = week.dates.map((d) => ({
    day: weekdayShort(d),
    energy: posByDate[d] ?? 0,
  }))

  const activeHabits = habits.filter((h) => h.active)
  const habitCounts: Record<string, number> = {}
  for (const c of weekCheckins) habitCounts[c.habitId] = (habitCounts[c.habitId] ?? 0) + 1
  const maxHabit = Math.max(1, ...Object.values(habitCounts))

  const heat: Record<string, number> = {}
  for (const c of weekCheckins) {
    const k = `${c.gameDate}|${c.habitId}`
    heat[k] = (heat[k] ?? 0) + 1
  }
  const heatClass = (n: number) =>
    n === 0 ? 'bg-slate-100' : n === 1 ? 'bg-indigo-200' : n === 2 ? 'bg-indigo-400' : 'bg-indigo-600'

  const start30 = dateAdd(today, -29)
  const baseXp = ledger
    .filter((e) => e.gameDate < start30 && e.delta > 0)
    .reduce((s, e) => s + e.delta, 0)
  let running = baseXp
  const trendData = Array.from({ length: 30 }, (_, i) => {
    const d = dateAdd(start30, i)
    running += posByDate[d] ?? 0
    return { day: monthDay(d), xp: running }
  })

  const startTs = new Date(`${week.start}T00:00:00`).getTime()
  const endTs = new Date(`${dateAdd(week.end, 1)}T00:00:00`).getTime()
  const weekRedemptions = redemptions.filter(
    (r) => r.redeemedAt >= startTs && r.redeemedAt < endTs,
  )

  const diffLabel = (a: number, b: number) => {
    const d = a - b
    if (d === 0) return '持平'
    return d > 0 ? `+${d}` : `${d}`
  }

  const isCurrentWeek = week.start === weekRange(today).start

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between px-1">
        <div>
          <div className="text-lg font-bold text-slate-800">统计</div>
          <div className="text-xs text-slate-400">
            {monthDay(week.start)} – {monthDay(week.end)}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAnchor(dateAdd(anchor, -7))}
            aria-label="上一周"
            className="h-8 w-8 rounded-full bg-white text-slate-500 shadow-sm active:bg-slate-100"
          >
            ‹
          </button>
          <button
            onClick={() => setAnchor(today)}
            className={`rounded-full px-3 py-1.5 text-xs shadow-sm ${
              isCurrentWeek ? 'bg-indigo-600 text-white' : 'bg-white text-slate-500'
            }`}
          >
            本周
          </button>
          <button
            onClick={() => setAnchor(dateAdd(anchor, 7))}
            aria-label="下一周"
            className="h-8 w-8 rounded-full bg-white text-slate-500 shadow-sm active:bg-slate-100"
          >
            ›
          </button>
        </div>
      </header>

      <section className="grid grid-cols-3 gap-2">
        {[
          { label: '获得能量', value: earned, color: 'text-indigo-600' },
          { label: '消耗能量', value: Math.abs(spent), color: 'text-rose-500' },
          { label: '净增', value: net, color: 'text-slate-800' },
          { label: '打卡次数', value: checkinCount, color: 'text-slate-800' },
          { label: '活跃天数', value: activeDays, color: 'text-slate-800' },
          { label: '本周兑换', value: weekRedemptions.length, color: 'text-slate-800' },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-white p-3 shadow-sm">
            <div className="text-[11px] text-slate-400">{item.label}</div>
            <div className={`mt-0.5 text-xl font-bold tabular-nums ${item.color}`}>{item.value}</div>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 text-sm font-semibold text-slate-700">每日能量</div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyData} margin={{ top: 8, right: 4, left: -28, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip cursor={{ fill: 'rgba(99,102,241,0.08)' }} />
              <Bar dataKey="energy" name="能量" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-700">习惯完成热力图</div>
          <div className="flex items-center gap-1 text-[10px] text-slate-400">
            <span>少</span>
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-100" />
            <span className="h-2.5 w-2.5 rounded-sm bg-indigo-200" />
            <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400" />
            <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
            <span>多</span>
          </div>
        </div>
        <div className="grid grid-cols-[24px_repeat(7,1fr)] items-center gap-1">
          <div />
          {week.dates.map((d) => (
            <div key={d} className="text-center text-[10px] text-slate-400">
              {weekdayShort(d)}
            </div>
          ))}
          {activeHabits.map((h) => (
            <div key={h.id} className="contents">
              <div className="text-center text-sm" title={h.name}>
                {h.emoji}
              </div>
              {week.dates.map((d) => {
                const n = heat[`${d}|${h.id}`] ?? 0
                return (
                  <div
                    key={d}
                    title={`${h.name} ${monthDay(d)} ×${n}`}
                    className={`aspect-square w-full rounded-md ${heatClass(n)}`}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 text-sm font-semibold text-slate-700">各习惯完成次数</div>
        <div className="space-y-2">
          {activeHabits.map((h) => {
            const n = habitCounts[h.id] ?? 0
            return (
              <div key={h.id} className="flex items-center gap-2">
                <div className="w-24 shrink-0 truncate text-xs text-slate-500">
                  {h.emoji} {h.name}
                </div>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${Math.round((n / maxHabit) * 100)}%` }}
                  />
                </div>
                <div className="w-6 text-right text-xs font-semibold text-slate-600 tabular-nums">{n}</div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 text-sm font-semibold text-slate-700">本周 vs 上周</div>
        <div className="space-y-2 text-sm">
          {[
            { label: '获得能量', cur: earned, prev: lastEarned },
            { label: '打卡次数', cur: checkinCount, prev: lastCount },
            { label: '活跃天数', cur: activeDays, prev: lastActive },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between">
              <span className="text-slate-500">{row.label}</span>
              <span className="tabular-nums">
                <span className="font-semibold text-slate-800">{row.cur}</span>
                <span className="mx-1 text-slate-300">vs</span>
                <span className="text-slate-400">{row.prev}</span>
                <span
                  className={`ml-2 text-xs font-semibold ${
                    row.cur - row.prev > 0
                      ? 'text-emerald-600'
                      : row.cur - row.prev < 0
                        ? 'text-rose-500'
                        : 'text-slate-400'
                  }`}
                >
                  {diffLabel(row.cur, row.prev)}
                </span>
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 text-sm font-semibold text-slate-700">近 30 天经验累计</div>
        <div className="h-40 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 8, right: 8, left: -28, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
                interval={6}
              />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Line type="monotone" dataKey="xp" name="累计经验" stroke="#8b5cf6" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {weekRedemptions.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-2 text-sm font-semibold text-slate-700">本周兑换</div>
          <div className="space-y-1.5">
            {weekRedemptions.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-sm">
                <span className="text-slate-600">🎁 {r.rewardName}</span>
                <span className="text-xs text-rose-500 tabular-nums">-{r.cost} 能量</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
