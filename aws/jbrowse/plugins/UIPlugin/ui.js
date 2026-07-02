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

  function injectWeightsPanel() {
    document.querySelectorAll('[data-testid="tracksContainer"]').forEach(container => {
      const viewPaper = container.closest('.MuiPaper-elevation12')
      if (!viewPaper) return
      const siblings = viewPaper.parentNode?.children
      if (!siblings || siblings.length < 2) return
      const belowDiv = siblings[siblings.length - 1]
      if (belowDiv.querySelector('.crispr-weights-panel')) return

      const panel = document.createElement('div')
      panel.className = 'crispr-weights-panel'
      panel.style.cssText = `
        padding: 12px 16px; font-family: Roboto, sans-serif; font-size: 13px;
        color: #333; background: #fafafa; border-top: 1px solid #ddd;
        display: flex; gap: 32px;
      `

      const continuousSection = document.createElement('div')
      const continuousTitle = document.createElement('div')
      continuousTitle.textContent = 'Continuous Scores (averaged)'
      continuousTitle.style.cssText = 'font-weight: 500; margin-bottom: 8px;'
      continuousSection.appendChild(continuousTitle)
      ;[
        { key: 'mitOfftargetscore', label: 'MIT Off-target Score (0-100)' },
        { key: 'cfdOfftargetscore', label: 'CFD Off-target Score (0-100)' },
      ].forEach(({ key, label }) => continuousSection.appendChild(makeCheckbox(key, label, 'continuous')))

      const booleanSection = document.createElement('div')
      const booleanTitle = document.createElement('div')
      booleanTitle.textContent = 'Boolean Filters (fail = instant red)'
      booleanTitle.style.cssText = 'font-weight: 500; margin-bottom: 8px;'
      booleanSection.appendChild(booleanTitle)
      ;[
        { key: 'passedOffTargetScore',     label: 'Passed Off-target Score' },
        { key: 'passedBowtie',             label: 'Passed Bowtie' },
        { key: 'acceptedBySgRnaScorer',    label: 'Accepted by sgRNA Scorer' },
        { key: 'acceptedByMm10db',         label: 'Accepted by Mm10db' },
        { key: 'passedSecondaryStructure', label: 'Passed Secondary Structure' },
        { key: 'passedG20',                label: 'Passed G20' },
        { key: 'passedTTTT',               label: 'Passed TTTT' },
        { key: 'passedATPercent',          label: 'Passed AT Percent' },
      ].forEach(({ key, label }) => booleanSection.appendChild(makeCheckbox(key, label, 'booleans')))

      panel.appendChild(continuousSection)
      panel.appendChild(booleanSection)
      belowDiv.appendChild(panel)
    })
  }

  function makeCheckbox(key, label, group) {
    const row = document.createElement('label')
    row.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-bottom: 6px; cursor: pointer;'
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.checked = false
    checkbox.addEventListener('change', () => {
      window.CRISPR.qualityConfig[group][key] = checkbox.checked
      window.CRISPR.updateColorFunction()
      refreshTracks()
    })
    const labelEl = document.createElement('span')
    labelEl.textContent = label
    row.appendChild(checkbox)
    row.appendChild(labelEl)
    return row
  }

  function refreshTracks() {
    const session = window.JBrowseSession
    if (!session) return
    // Delay to let BroadcastChannel message reach the worker before reload
    setTimeout(() => {
      session.views.forEach(view => {
        view.tracks.forEach(track => {
          track.displays.forEach(display => display.reload())
        })
      })
    }, 100)
  }

  function mountUI() {
    if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return
    new MutationObserver(() => {
      injectDownloadButton()
      injectWeightsPanel()
    }).observe(document.body, { childList: true, subtree: true })
  }

  CRISPR.mountUI = mountUI

})(window.CRISPR = window.CRISPR || {})