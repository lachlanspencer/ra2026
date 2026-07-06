(function () {
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = src
      s.onload = resolve
      s.onerror = () => reject(new Error(`Failed to load ${src}`))
      document.head.appendChild(s)
    })
  }

  class CRISPRPlugin {
    install(pluginManager) {}

    async configure() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return

      try {
        // Load modules in dependency order
        await loadScript('/plugins/DownloadPlugin/bigbed.js')
        await loadScript('/plugins/DownloadPlugin/download.js')
        // Start the UI
        window.crackling.mountUI()
      } catch (err) {
        console.error('CRISPRPlugin failed to load:', err)
      }
    }
  }

  globalThis.JBrowsePluginDownloadPlugin = { default: CRISPRPlugin }
})()