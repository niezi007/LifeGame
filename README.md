# 人生游戏 · LifeGame

把日常好习惯变成可积累的能量：**打卡得能量 → 能量兑换奖励 → 累计能量变成经验 → 经验升级 → 每周自动统计**。

- 需求文档：`F:\叶子的正念知识库\Outputs\05-人生游戏系统\需求文档.md`
- 形态：手机优先 PWA（本地优先，无后端），安卓/vivo Chrome 安装到主屏
- 技术栈：React 19 + Vite + TypeScript + Tailwind CSS 4 + Dexie(IndexedDB) + Recharts + vite-plugin-pwa

## 本地一键启动（不用敲命令）

桌面有两个按钮（双击即可）：

- **启动人生游戏.bat**：启动本地服务并自动打开 `http://127.0.0.1:4173/`；若服务已在运行则直接打开浏览器。
- **停止人生游戏.bat**：停止本地服务。

也可直接双击项目目录里的 `start-server.bat` / `stop-server.bat`（桌面按钮是调用它们）。
服务以最小化窗口运行（任务栏标题 `LifeGame Server`），日志写在 `logs/server.log`；关掉该窗口等于停止服务。

## 开发

```bash
npm install
npm run dev       # 本地开发
npm run test      # 领域逻辑单测（vitest）
npm run build     # 类型检查 + 生产构建（输出 dist/）
npm run preview   # 预览构建产物
```

## 部署（免费）

1. 把本仓库推到 GitHub（public 或 private 均可，Cloudflare Pages 支持私有仓库）。
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git → 选择本仓库。
3. 构建命令 `npm run build`，输出目录 `dist`。
4. 部署完成后得到 `https://<project>.pages.dev`（自带 HTTPS）。
5. vivo 手机用 Chrome 打开 → 菜单 →「安装应用 / 添加到主屏幕」。

备选：Vercel / GitHub Pages（同样免费、自带 HTTPS）。

### GitHub Pages（项目站点，子路径 `/LifeGame/`）

仓库已带 `.github/workflows/deploy-pages.yml`：推送到 `main` 后自动测试、构建（`VITE_BASE=/LifeGame/`）并发布 `dist/`。

首次需要：GitHub 仓库 **Settings → Pages → Build and deployment → Source 选 `GitHub Actions`**，
然后在 **Actions** 页运行一次 `Deploy to GitHub Pages`。之后访问 `https://<用户名>.github.io/LifeGame/`。

- 部署路径由环境变量 `VITE_BASE` 控制：本地与 Cloudflare Pages 用默认 `/`，GitHub Pages 用 `/LifeGame/`。
- 注意：不要用「Deploy from a branch → main / root」——那会把 Vite 开发入口当站点，页面是白的。
- `pages.dev` 在中国大陆直连打不开；GitHub Pages 国内访问也不稳定，仅作备用入口。

## 改习惯 / 礼品 / 外观

- **外观**（`src/index.css`、各页面组件）：随便改，推送后新版本自动生效，手机里的打卡数据不动。
- **习惯、礼品、等级、徽章**：都在 `src/domain/constants.ts` 里改。
  - 启动时 `syncSeedData()` 会把常量同步到手机本地库：新 id 会插入；已有 id 的字段（名称/分值/顺序/价格等）会更新；常量里删掉的 id 只做**软下线**（`active=false`），不删除历史记录。
  - 改分值 / 改价只影响**之后**的打卡和兑换，历史能量流水保留当时的值，不会追溯重算。
  - **尽量别改已有条目的 `id`**：改了等于新建一条，旧 id 会被下线，历史统计里那条会消失（数据还在库里，但界面上看不到）。
- 数据永远在浏览器 IndexedDB 里，按「源」（协议 + 域名 + 端口）隔离：只要访问地址不变，推送代码不会影响数据；**换域名等于换一个空库**，需要用「我的 → 导出 / 导入 JSON」迁移。

## 功能（P0）

- 今日：9 个习惯打卡 / 撤销、能量余额、经验进度条、等级、连续天数、今日已得
- 统计：周切换、本周概览、每日能量柱状图、习惯热力图、各习惯次数、本周 vs 上周、30 天经验曲线、本周兑换
- 兑换：体验类 + 消费类礼品、二次确认、兑换记录、标记已兑现
- 我的：14 个徽章墙、规则说明、导出 / 导入 JSON、7 天未备份提醒
- 本地优先：IndexedDB 存储，Service Worker 离线可打卡
- 机制：能量=余额（可消耗），经验=累计正向能量（只增不减）；兑换只扣能量；断签只归零连续天数；连续 7/14/30/60/100 天里程碑奖励

## 目录

```
src/
  domain/        纯函数：类型、常量（习惯/等级/徽章/礼品）、游戏规则
  db/            Dexie schema、读写动作、数据导入导出、useGameData
  features/      today / stats / rewards / me 四个页面
  App.tsx        底部 Tab 导航
scripts/         图标生成脚本
public/icons/    PWA 图标
```
