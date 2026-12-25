import { useRef, useState } from 'react'
import { exportData, importData, markBackupNow } from '../../db/db'
import { runAction } from '../../db/connection'
import { clearDiagLog, formatDiagTime, readDiagLog, type DiagEntry } from '../../db/diag'
import { useGameData } from '../../db/useGameData'
import { BADGES } from '../../domain/constants'
import { todayStr } from '../../domain/game'
import type { ExportPayload } from '../../db/db'

export default function MePage() {
  const { loading, userBadges, meta, checkins } = useGameData()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [log, setLog] = useState<DiagEntry[]>(() => readDiagLog())
  const timer = useRef<number | null>(null)

  if (loading) return <div className="py-10 text-center text-sm text-slate-400">加载中…</div>

  const showToast = (msg: string) => {
    setToast(msg)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 1800)
  }

  const logText = log
    .slice(-40)
    .map((e) => `${formatDiagTime(e.t)} ${e.tag}${e.detail ? ` ${e.detail}` : ''}`)
    .join('\n')

  const handleCopyLog = async () => {
    const fresh = readDiagLog()
    setLog(fresh)
    const text = fresh
      .slice(-40)
      .map((e) => `${formatDiagTime(e.t)} ${e.tag}${e.detail ? ` ${e.detail}` : ''}`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(text || '（暂无日志）')
      showToast('已复制诊断日志')
    } catch {
      showToast('复制失败，请展开后手动选择')
    }
  }

  const handleClearLog = () => {
    clearDiagLog()
    setLog([])
    showToast('已清空诊断日志')
  }

  const handleReload = () => {
    window.location.reload()
  }

  const earned = new Set(userBadges.map((b) => b.code))
  const earnedAt = new Map(userBadges.map((b) => [b.code, b.earnedAt]))
  const lastBackupRow = meta.find((m) => m.key === 'lastBackupAt')
  const lastBackup = lastBackupRow ? Number(lastBackupRow.value) : null
  const lastBackupText = lastBackup
    ? new Date(lastBackup).toLocaleString('zh-CN', { hour12: false })
    : '尚未备份'

  const handleExport = async () => {
    const result = await runAction(() => exportData(), 5000, 'export')
    if (!result.ok) {
      showToast('导出失败，已重新连接，请再试一次')
      return
    }
    try {
      const payload = result.value
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `life-game-backup-${todayStr()}.json`
      a.click()
      URL.revokeObjectURL(url)
      await markBackupNow()
      showToast('已导出备份')
    } catch {
      showToast('导出失败')
    }
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text) as ExportPayload
      if (!window.confirm('导入会覆盖当前所有数据，确定继续？')) return
      const result = await runAction(() => importData(data), 8000, 'import')
      if (!result.ok) {
        showToast('导入失败，已重新连接，请再试一次')
        return
      }
      await markBackupNow()
      showToast('导入成功')
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <div className="space-y-4">
      <header className="px-1">
        <div className="text-lg font-bold text-slate-800">我的</div>
        <div className="text-xs text-slate-400">徽章、规则与数据</div>
      </header>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-700">徽章墙</div>
          <div className="text-xs text-slate-400">
            已解锁 {earned.size} / {BADGES.length}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {BADGES.map((b) => {
            const ok = earned.has(b.code)
            const ts = earnedAt.get(b.code)
            return (
              <div
                key={b.code}
                className={`rounded-2xl border p-3 ${
                  ok ? 'border-indigo-100 bg-indigo-50/60' : 'border-slate-100 bg-slate-50 opacity-60'
                }`}
              >
                <div className={`text-2xl ${ok ? '' : 'grayscale'}`}>{b.icon}</div>
                <div className="mt-1 text-sm font-semibold text-slate-800">{b.name}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{b.description}</div>
                <div className="mt-1.5 text-[10px] text-slate-400">
                  {ok && ts ? `已解锁 ${new Date(ts).toLocaleDateString('zh-CN')}` : '未解锁'}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 text-sm font-semibold text-slate-700">规则（一屏看完）</div>
        <ul className="space-y-1.5 text-xs leading-relaxed text-slate-500">
          <li>· 打卡得能量；能量是余额，可兑换礼品</li>
          <li>· 经验 = 累计获得的正向能量，只增不减；升级看经验</li>
          <li>· 兑换只扣能量，不影响经验和等级</li>
          <li>· 每天 0 点切分；断签只让连续天数归零，不扣能量、不清经验</li>
          <li>· 连续 7 / 14 / 30 / 60 / 100 天有里程碑奖励（终身各一次）</li>
          <li>· 数据只存在手机本地，记得定期导出备份</li>
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-1 text-sm font-semibold text-slate-700">数据备份</div>
        <div className="text-xs text-slate-400">
          最近备份：{lastBackupText} · 共 {checkins.length} 条打卡
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={handleExport}
            className="h-10 rounded-full bg-indigo-600 text-sm font-semibold text-white shadow-sm shadow-indigo-200 active:scale-95"
          >
            导出 JSON
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="h-10 rounded-full border border-indigo-200 bg-indigo-50 text-sm font-semibold text-indigo-700 active:scale-95"
          >
            导入 JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImport}
          />
        </div>
        <div className="mt-2 text-[11px] text-slate-400">
          换手机或清浏览器数据前，先导出一份；导入会覆盖当前数据。
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="text-sm font-semibold text-slate-700">诊断日志</div>
        <div className="mt-1 text-[11px] text-slate-400">
          最近 {log.length} 条 · 排查「切后台回来后点击没反应」用；仅存在本机
        </div>
        <div className="mt-2 flex gap-2">
          <button
            onClick={handleCopyLog}
            className="h-9 flex-1 rounded-full border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 active:scale-95"
          >
            复制日志
          </button>
          <button
            onClick={handleClearLog}
            className="h-9 flex-1 rounded-full border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 active:scale-95"
          >
            清空
          </button>
        </div>
        <details
          className="mt-2"
          onToggle={(e) => {
            if ((e.currentTarget as HTMLDetailsElement).open) setLog(readDiagLog())
          }}
        >
          <summary className="cursor-pointer text-xs text-indigo-600">展开查看</summary>
          <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-slate-50 p-2 text-[10px] leading-relaxed text-slate-500">
            {logText || '（暂无日志）'}
          </pre>
        </details>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-700">关于</div>
          <button
            onClick={handleReload}
            className="h-8 rounded-full border border-slate-200 px-3 text-xs font-semibold text-slate-500 active:scale-95"
          >
            重新加载应用
          </button>
        </div>
        <div className="mt-1 text-xs text-slate-400">
          人生游戏 LifeGame · v0.1 · 本地优先 PWA，数据不离开手机
        </div>
      </section>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center">
          <div className="rounded-full bg-slate-800/90 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  )
}
