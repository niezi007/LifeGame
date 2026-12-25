import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { diagLog } from './db/diag'
import './index.css'

diagLog('boot', __BUILD_TIME__)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
