import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// 部署路径：Cloudflare Pages / 本地 = '/'；GitHub Pages 项目站点 = '/LifeGame/'
// 构建时用环境变量覆盖，例如 VITE_BASE=/LifeGame/ npm run build
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  base,
  define: {
    // 写进构建产物，手机上诊断日志里能看出跑的是哪一次构建
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.ico'],
      manifest: {
        name: '人生游戏 · LifeGame',
        short_name: '人生游戏',
        description: '把日常好习惯变成可积累的能量',
        theme_color: '#4f46e5',
        background_color: '#f8fafc',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
})
