export function offlineSetup() {
  const status = document.getElementById('offlineStatus')
  const button = document.getElementById('download')
  const guide = document.getElementById('installGuide')
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone
  if (location.protocol === 'file:') {
    guide.textContent =
      'This standalone file includes all courses, scenery and music. Keep the file to play offline.'
    button.hidden = true
    return
  }
  if (!import.meta.env.PROD || !navigator.serviceWorker || !window.isSecureContext) {
    status.textContent = 'Offline downloads require the production build on HTTPS or localhost.'
    button.hidden = true
    return
  }
  const base = new URL('./', location.href)
  const worker = new URL('sw.js', base)
  if (standalone)
    guide.textContent =
      'Stay online until the download finishes. Your browser can remove saved courses if storage runs low.'
  function ready(reg) {
    status.textContent = reg.waiting
      ? 'Update saved. Close all game windows and reopen to play the new version.'
      : 'Ready offline · 14 courses saved on this device.'
    button.hidden = true
  }
  async function download() {
    button.disabled = true
    status.textContent = 'Saving terrain, textures and music. Keep this window open…'
    try {
      const reg = await navigator.serviceWorker.register(worker, { scope: base.href, updateViaCache: 'none' })
      const job = reg.installing
      if (job)
        await new Promise((resolve, reject) => {
          const check = () => {
            if (job.state === 'redundant') reject(new Error('Download interrupted'))
            if (job.state === 'installed' || job.state === 'activated') resolve()
          }
          job.addEventListener('statechange', check)
          check()
        })
      await navigator.serviceWorker.ready
      ready(reg)
    } catch {
      status.textContent =
        'Could not save this version. Check the connection and available space, then retry.'
      button.disabled = false
    }
  }
  button.onclick = download
  navigator.serviceWorker
    .getRegistration(base.href)
    .then((reg) => {
      if (reg?.active?.scriptURL === worker.href) ready(reg)
      else if (standalone) download()
    })
    .catch(() => {
      status.textContent = 'Offline storage is unavailable in this browser.'
    })
}
