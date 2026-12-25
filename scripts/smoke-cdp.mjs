// 冒烟测试：通过 Chrome DevTools Protocol 检查预览页面的渲染与交互
const PORT = process.env.CDP_PORT ?? '9222'
const URL_MATCH = process.env.APP_URL ?? '127.0.0.1:4173'

const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()
const page = list.find((t) => t.type === 'page' && t.url.includes(URL_MATCH))
if (!page) {
  console.error('未找到目标页面', list.map((t) => t.url))
  process.exit(1)
}

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})

const exceptions = []
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.method === 'Runtime.exceptionThrown') {
    exceptions.push(msg.params.exceptionDetails?.text ?? 'unknown exception')
  }
})

let seq = 0
function send(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++seq
    const handler = (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id === id) {
        ws.removeEventListener('message', handler)
        resolve(msg)
      }
    }
    ws.addEventListener('message', handler)
    ws.send(JSON.stringify({ id, method, params }))
  })
}

async function evalText(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  return res.result?.result?.value
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

await send('Runtime.enable')
await sleep(2500)

const text = await evalText('document.body.innerText')
console.log('--- 今日 ---')
for (const c of ['今日', '当前能量', '连续打卡', '12 点前睡觉', '研究 AI 1 小时']) {
  console.log(`${text?.includes(c) ? 'OK  ' : 'MISS'} ${c}`)
}

const clicked = await evalText(`(() => {
  const btns = [...document.querySelectorAll('button')].filter(b => /^\\+\\d+$/.test(b.innerText.trim()));
  if (!btns.length) return 'no button';
  btns[0].click();
  return 'clicked ' + btns[0].innerText.trim();
})()`)
console.log('click:', clicked)
await sleep(700)
const text2 = await evalText('document.body.innerText')
console.log('打卡后出现 ×1:', text2?.includes('×1'))

async function switchTab(label) {
  await evalText(`(() => {
    const b = [...document.querySelectorAll('nav button')].find(x => x.innerText.includes('${label}'));
    if (b) b.click();
    return !!b;
  })()`)
  await sleep(900)
  return evalText('document.body.innerText')
}

const statsText = await switchTab('统计')
console.log('--- 统计 ---')
for (const c of ['统计', '每日能量', '习惯完成热力图', '各习惯完成次数', '本周 vs 上周', '近 30 天经验累计']) {
  console.log(`${statsText?.includes(c) ? 'OK  ' : 'MISS'} ${c}`)
}

const rewardsText = await switchTab('兑换')
console.log('--- 兑换 ---')
for (const c of ['可用能量', '烧烤', '小火锅', '按摩', '短途游', '兑换记录']) {
  console.log(`${rewardsText?.includes(c) ? 'OK  ' : 'MISS'} ${c}`)
}

const meText = await switchTab('我的')
console.log('--- 我的 ---')
for (const c of ['徽章墙', '初次启程', '导出 JSON', '导入 JSON', '规则（一屏看完）', '诊断日志', '重新加载应用']) {
  console.log(`${meText?.includes(c) ? 'OK  ' : 'MISS'} ${c}`)
}

console.log('runtime exceptions:', exceptions.length ? exceptions : 'none')
ws.close()
