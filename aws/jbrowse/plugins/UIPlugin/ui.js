(function (CRISPR) {
  function injectDownloadButton() {
    document.querySelectorAll('[data-testid="view_menu_icon"]').forEach(menuBtn => {
      if (menuBtn.parentNode.querySelector('.crispr-btn')) return
      const btn = document.createElement('button')
      btn.className = 'crispr-btn'
      btn.textContent = 'Download Range'
      btn.title = 'Download CRISPR guides for visible region'
      btn.style.cssText = `
        background: none; border: none; cursor: pointer; color: white;
        font-size: 13px; font-weight: 500; padding: 4px 8px;
        border-radius: 4px; font-family: Roboto, sans-serif; letter-spacing: 0.5px;
      `
      btn.onmouseover = () => btn.style.background = 'rgba(255,255,255,0.15)'
      btn.onmouseout  = () => btn.style.background = 'none'
      btn.addEventListener('click', CRISPR.handleDownload)
      menuBtn.parentNode.insertBefore(btn, menuBtn.nextSibling)
    })
  }

  function injectInsideTrackPanel() {
    document.querySelectorAll('[data-testid="tracksContainer"]').forEach(container => {
      if (container.parentNode.querySelector('.crispr-inside-panel')) return
      const panel = document.createElement('div')
      panel.className = 'crispr-inside-panel'
      panel.style.cssText = `
        background: #f5f5f5; border-top: 1px solid #ccc;
        padding: 8px 12px; font-family: Roboto, sans-serif;
        font-size: 13px; color: #333;
      `
      panel.textContent = 'Hello from inside the track panel!'
      container.parentNode.insertBefore(panel, container.nextSibling)
    })
  }

  function injectBelowViewPanel() {
    document.querySelectorAll('[data-testid="tracksContainer"]').forEach(container => {
      const viewPaper = container.closest('.MuiPaper-elevation12')
      if (!viewPaper) return
      const siblings = viewPaper.parentNode?.children
      if (!siblings || siblings.length < 2) return
      const belowDiv = siblings[siblings.length - 1]
      if (belowDiv.querySelector('.crispr-below-panel')) return
      const panel = document.createElement('div')
      panel.className = 'crispr-below-panel'
      panel.style.cssText = `
        padding: 8px 12px; font-family: Roboto, sans-serif;
        font-size: 13px; color: #333;
      `
      panel.textContent = 'Hello from below the track view!'
      belowDiv.appendChild(panel)
    })
  }

  function mountUI() {
    if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return
    const observer = new MutationObserver(() => {
      injectDownloadButton()
      // injectInsideTrackPanel()
      // injectBelowViewPanel()
    })
    observer.observe(document.body, { childList: true, subtree: true })
  }

  CRISPR.mountUI = mountUI

})(window.CRISPR = window.CRISPR || {})