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

  class UIPlugin {
    install(pluginManager) {}

    async configure() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return
      try {
        // Load modules in dependency order
        await loadScript('/plugins/UIPlugin/ui.js')
        // Start the UI
        window.UI.mountUI()
      } catch (err) {
        console.error('UIPlugin failed to load:', err)
      }
    }
  }

  globalThis.JBrowsePluginUIPlugin = { default: UIPlugin }
})()