import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Capture Chromium's install prompt as early as possible so it is never missed before React mounts
window.__orbisDeferredInstallPrompt = null
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  window.__orbisDeferredInstallPrompt = event
  window.dispatchEvent(new CustomEvent('orbis:install-prompt-ready'))
})

window.addEventListener('appinstalled', () => {
  window.__orbisDeferredInstallPrompt = null
  try {
    localStorage.setItem('orbis_pwa_installed', '1')
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('orbis:app-installed'))
})

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller)
    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return
      refreshing = true
      window.location.reload()
    })

    const activateWaiting = (reg) => {
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' })
      }
    }

    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        activateWaiting(reg)
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              activateWaiting(reg)
            }
          })
        })

        const checkUpdate = () => reg.update().catch(() => {})
        checkUpdate()

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkUpdate()
        })
        window.addEventListener('focus', checkUpdate)
        window.addEventListener('online', checkUpdate)
        setInterval(checkUpdate, 5 * 60 * 1000)
      })
      .catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
