(function (crackling) {
  const resizedGuideDisplays = new WeakSet()
  const DEFAULT_GUIDE_DISPLAY_HEIGHT = 500
  const TRACKS_WINDOW_CHROME_HEIGHT = 100
  let containerObserver = null

  function injectDownloadButton() {
    document.querySelectorAll('[data-testid="view_menu_icon"]').forEach(menuBtn => {
      if (menuBtn.parentNode.querySelector('.crispr-btn')) return
      const btn = document.createElement('button')
      btn.className = 'crispr-btn'
      btn.textContent = 'Download Range'
      btn.title = 'Download crackling guides for visible region'
      btn.style.cssText = `
        background: none; border: none; cursor: pointer; color: white;
        font-size: 13px; font-weight: 500; padding: 4px 8px;
        border-radius: 4px; font-family: Roboto, sans-serif; letter-spacing: 0.5px;
      `
      btn.onmouseover = () => btn.style.background = 'rgba(255,255,255,0.15)'
      btn.onmouseout  = () => btn.style.background = 'none'
      btn.addEventListener('click', crackling.handleDownload)
      menuBtn.parentNode.insertBefore(btn, menuBtn.nextSibling)
    })
  }

  function setDefaultGuideDisplayHeight() {
    const view = window.JBrowseSession?.views?.[0]
    if (!view) return

    ;(view.tracks || []).forEach(track => {
      ;(track.displays || []).forEach(display => {
        if (typeof display.setHeight === 'function') {
          display.setHeight(DEFAULT_GUIDE_DISPLAY_HEIGHT)
        }
        // Hide translation on reference sequence displays
        if (typeof display.toggleShowTranslation === 'function' && display.showTranslation) {
          display.toggleShowTranslation()
        }
      })
    })
  }

  function setDefaultTracksWindowHeight() {
    const trackPaper = document.querySelector('[data-testid="tracksContainer"] .MuiPaper-outlined')

    if (!trackPaper) {
      containerObserver = null
      document.querySelectorAll('[data-testid="tracksContainer"]').forEach(container => {
        const viewPaper = container.closest('.MuiPaper-elevation12')
        container.style.minHeight = `${DEFAULT_GUIDE_DISPLAY_HEIGHT}px`
        if (viewPaper) viewPaper.style.minHeight = `${DEFAULT_GUIDE_DISPLAY_HEIGHT + TRACKS_WINDOW_CHROME_HEIGHT}px`
      })
    } else {
      document.querySelectorAll('[data-testid="tracksContainer"]').forEach(container => {
        const viewPaper = container.closest('.MuiPaper-elevation12')
        container.style.minHeight = ''
        if (viewPaper) viewPaper.style.minHeight = ''
      })
      syncContainerToOverlay()
    }
  }

  function syncContainerToOverlay() {
    if (containerObserver) return

    const trackPaper = document.querySelector('[data-testid="tracksContainer"] .MuiPaper-outlined')
    if (!trackPaper) return

    const tracksContainer = document.querySelector('[data-testid="tracksContainer"]')
    const viewPaper = tracksContainer?.closest('.MuiPaper-elevation12')

    containerObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const newHeight = entry.contentRect.height
        if (tracksContainer) {
          tracksContainer.style.minHeight = `${newHeight}px`
        }
        if (viewPaper) {
          viewPaper.style.minHeight = `${newHeight + TRACKS_WINDOW_CHROME_HEIGHT}px`
        }
      }
    })

    containerObserver.observe(trackPaper)
  }

  const GUIDE_FIELD_LABELS = {
    seq: 'Guide sequence',
    sgrnascorer2score: 'sgRNA Scorer 2',
    isUnique: 'Unique target',
    passedG20: 'Accepted by CHOPCHOP',
    passedTTTT: 'Contains TTTT',
    passedATPercent: 'Passed AT percentage',
    passedSecondaryStructure: 'Passed secondary structure',
    ssL1: 'L1',
    ssStructure: 'Structure',
    ssEnergy: 'Energy',
    acceptedByMm10db: 'Accepted by mm10db',
    acceptedBySgRnaScorer: 'Accepted by sgRNA Scorer',
    consensusCount: 'Consensus count',
    passedBowtie: 'Passed Bowtie',
    passedOffTargetScore: 'Passed off-target score',
    AT: 'AT percentage',
    bowtieChr: 'Chromosome',
    bowtieStart: 'Start',
    bowtieEnd: 'End',
    mitOfftargetscore: 'MIT off-target score',
    cfdOfftargetscore: 'CFD off-target score',
    passedAvoidLeadingT: 'Passed leading T check',
  }

  const GUIDE_FIELD_ORDER = [
    'seq',
    'sgrnascorer2score',
    'isUnique',
    'passedG20',
    'passedTTTT',
    'passedATPercent',
    'passedSecondaryStructure',
    'passedBowtie',
    'passedOffTargetScore',
    'mitOfftargetscore',
    'cfdOfftargetscore',
    'acceptedByMm10db',
    'acceptedBySgRnaScorer',
    'consensusCount',
    'AT',
    'ssL1',
    'ssStructure',
    'ssEnergy',
    'bowtieChr',
    'bowtieStart',
    'bowtieEnd',
    'passedAvoidLeadingT',
  ]

  // Edit these five objects to rename a menu, move a field, or add/remove a
  // menu. Every field name here must be one of the keys in GUIDE_FIELD_LABELS.
  const GUIDE_FIELD_GROUPS = [
    { title: 'Guide', fields: [
      'seq', 'consensusCount', 'isUnique'
    ] },
    { title: 'On-Target Results', fields: [
      'acceptedByMm10db', 'acceptedBySgRnaScorer', 'passedG20'
    ] },
    { title: 'Off Target Results', fields: [
      'mitOfftargetscore', 'cfdOfftargetscore', 'passedOffTargetScore'
    ] },
    { title: 'Additional Details', fields: [
      'sgrnascorer2score', 'AT', 'passedTTTT', 'passedAvoidLeadingT', 'passedSecondaryStructure', 'ssL1', 'ssStructure', 'ssEnergy' 
    ] },
    { title: 'Bowtie Alignment', fields: [
      'bowtieStart', 'bowtieEnd', 'bowtieChr'
    ] },
  ]

  const GUIDE_FIELD_TRANSFORMS = {
    passedTTTT: value => !parseBoolean(value),

    sgrnascorer2score: value => {
      const number = Number(value)
      return Number.isFinite(number) ? number.toFixed(2) : value
    },

    mitOfftargetscore: value => {
      const number = Number(value)
      return Number.isFinite(number) ? Math.round(number) : value
    },

    cfdOfftargetscore: value => {
      const number = Number(value)
      return Number.isFinite(number) ? Math.round(number) : value
    },
  }

  function getDetailRow(labelElement) {
    let element = labelElement.parentElement
    while (element && element !== document.body) {
      const fieldCount = element.querySelectorAll('[data-crispr-guide-field]').length
      if (fieldCount === 1 && element.textContent.trim() !== labelElement.textContent.trim()) {
        return element
      }
      element = element.parentElement
    }
    return null
  }

  function parseBoolean(value) {
    if (typeof value === 'boolean') return value

    const normalized = String(value).trim().toLowerCase()

    if (['true', '1', 'yes'].includes(normalized)) return true
    if (['false', '0', 'no'].includes(normalized)) return false

    return Boolean(value)
  }

  function TransformGuides() {
    let transformedField = false

    document.querySelectorAll('[data-crispr-guide-field]').forEach(labelElement => {
      const field = labelElement.dataset.crisprGuideField
      const transform = GUIDE_FIELD_TRANSFORMS[field]

      if (!transform) return

      const valueContainer = labelElement.nextElementSibling
      if (!valueContainer) return

      const valueElement = valueContainer.querySelector('span')
      if (!valueElement) return

      const currentValue = valueElement.textContent.trim()

      // If this is the value we produced ourselves on the previous pass,
      // do not transform it again.
      if (valueElement.dataset.crisprTransformedValue === currentValue) {
        return
      }

      const transformedValue = transform(currentValue)
      const transformedString = String(transformedValue)

      // Store both the input and output.
      valueElement.dataset.crisprLastInput = currentValue
      valueElement.dataset.crisprTransformedValue = transformedString

      if (currentValue !== transformedString) {
        valueElement.textContent = transformedString
        transformedField = true
      }
    })

    return transformedField
  }

  let guideTransformFrame1 = null
  let guideTransformFrame2 = null

  function scheduleGuideTransform() {
    // Cancel any previously scheduled transformation.
    if (guideTransformFrame1 !== null) {
      cancelAnimationFrame(guideTransformFrame1)
      guideTransformFrame1 = null
    }

    if (guideTransformFrame2 !== null) {
      cancelAnimationFrame(guideTransformFrame2)
      guideTransformFrame2 = null
    }

    // First frame: wait for JBrowse's current DOM update.
    guideTransformFrame1 = requestAnimationFrame(() => {
      guideTransformFrame1 = null

      // Second frame: JBrowse can update the label and value in
      // separate render passes, so wait one more frame.
      guideTransformFrame2 = requestAnimationFrame(() => {
        guideTransformFrame2 = null

        renameGuideDetailLabels()
        TransformGuides()
      })
    })
  }

  function reorderGuideDetailRows() {
    const groups = new Map()
    document.querySelectorAll('[data-crispr-guide-field]').forEach(labelElement => {
      // Never treat rows already moved into our custom dropdowns as a fresh
      // JBrowse details list.
      if (labelElement.closest('.crispr-guide-detail-dropdowns')) return
      const row = getDetailRow(labelElement)
      const order = GUIDE_FIELD_ORDER.indexOf(labelElement.dataset.crisprGuideField)
      if (!row || order === -1 || !row.parentElement) return
      const rows = groups.get(row.parentElement) || []
      rows.push({ row, order })
      groups.set(row.parentElement, rows)
    })

    groups.forEach((rows, container) => {
      const alreadyHasDropdowns = Array.from(container.children).some(child =>
        child.classList?.contains('crispr-guide-detail-dropdowns'),
      )
      if (rows.length < 2 || container.dataset.crisprGuideReordered === 'true' || alreadyHasDropdowns) return
      container.dataset.crisprGuideReordered = 'true'
      rows.sort((a, b) => a.order - b.order)

      const rowsByField = new Map(rows.map(({ row }) => {
        const field = row.querySelector('[data-crispr-guide-field]').dataset.crisprGuideField
        return [field, row]
      }))
      const dropdowns = document.createElement('div')
      dropdowns.className = 'crispr-guide-detail-dropdowns'
      dropdowns.style.cssText = 'margin: 8px 0; width: 100%;'

      GUIDE_FIELD_GROUPS.forEach(({ title, fields }, index) => {
        const dropdown = document.createElement('details')
        dropdown.open = index === 0
        dropdown.style.cssText = 'margin: 6px 0; border: 1px solid #ddd; border-radius: 4px; padding: 4px 8px;'

        const summary = document.createElement('summary')
        summary.textContent = title
        summary.style.cssText = 'cursor: pointer; font-weight: 500; padding: 4px 0;'
        dropdown.appendChild(summary)

        fields.forEach(field => {
          const row = rowsByField.get(field)
          if (row) dropdown.appendChild(row)
        })
        dropdowns.appendChild(dropdown)
      })
      container.appendChild(dropdowns)
    })
  }

  function renameGuideDetailLabels() {
    let renamedField = false

    document.querySelectorAll('dt, td, span, div').forEach(element => {
      if (element.children.length !== 0) return

      // If this element already has the original field key,
      // don't try to infer it from the visible label.
      if (element.dataset.crisprGuideField) {
        return
      }

      const label = element.textContent.trim()
      const replacement = GUIDE_FIELD_LABELS[label]

      if (replacement) {
        element.dataset.crisprGuideField = label
        element.textContent = replacement
        renamedField = true
      }
    })

    return renamedField
  }

  function detailCoordinates(panel) {
    const text = panel.textContent.replace(/\u00a0/g, ' ')
    const match = text.match(/:\s*([0-9][0-9,]*)\s*(?:\.\.|-|–)\s*([0-9][0-9,]*)/)
    if (match) {
      return {
        start: Number(match[1].replace(/,/g, '')),
        end: Number(match[2].replace(/,/g, '')),
      }
    }
    return {}
  }

  function getFeatureDetailsPanel(sequenceButton) {
    let panel = sequenceButton.parentElement
    while (panel && panel !== document.body) {
      const { start, end } = detailCoordinates(panel)
      if (start !== undefined && end !== undefined) {
        return panel
      }
      panel = panel.parentElement
    }
    return null
  }

  function injectSelectedGuideDownloadButton() {
    document.querySelectorAll('button').forEach(sequenceButton => {
      if (!/^show feature sequence$/i.test(sequenceButton.textContent.trim())) return
      const actionRow = sequenceButton.parentElement
      if (!actionRow || actionRow.querySelector('.crispr-guide-download-btn')) return

      const btn = document.createElement('button')
      btn.className = `${sequenceButton.className} crispr-guide-download-btn`
      btn.textContent = 'Download guide CSV'
      btn.title = 'Download this guide as a one-row CSV file'
      btn.type = 'button'
      btn.addEventListener('click', () => {
        const panel = getFeatureDetailsPanel(sequenceButton)
        const { start, end } = panel ? detailCoordinates(panel) : {}
        const session = window.JBrowseSession
        const refName = session?.views?.[0]?.displayedRegions?.[0]?.refName
        if (!window.crackling.handleSelectedGuideDownload) {
          alert('Guide download is still loading; please try again in a moment')
          return
        }
        window.crackling.handleSelectedGuideDownload({ refName, start, end })
      })
      sequenceButton.insertAdjacentElement('afterend', btn)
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
      continuousTitle.textContent = 'Continuous Scores (min threshold)'
      continuousTitle.style.cssText = 'font-weight: 500; margin-bottom: 8px;'
      continuousSection.appendChild(continuousTitle)
      ;[
        { key: 'mitOfftargetscore', label: 'MIT Off-target Score' },
        { key: 'cfdOfftargetscore', label: 'CFD Off-target Score' },
      ].forEach(({ key, label }) => continuousSection.appendChild(makeSlider(key, label)))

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
      ].forEach(({ key, label }) => booleanSection.appendChild(makeCheckbox(key, label)))

      panel.appendChild(continuousSection)
      panel.appendChild(booleanSection)
      belowDiv.appendChild(panel)
    })
  }

  function makeSlider(key, label) {
    const row = document.createElement('div')
    row.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-bottom: 8px;'

    const labelEl = document.createElement('span')
    labelEl.textContent = label
    labelEl.style.cssText = 'width: 180px; flex-shrink: 0;'

    const slider = document.createElement('input')
    slider.type = 'range'
    slider.min = 0
    slider.max = 100
    slider.step = 1
    slider.value = window.crackling.qualityConfig.continuous[key] ?? 0
    slider.style.cssText = 'width: 120px;'

    const valueEl = document.createElement('span')
    valueEl.textContent = slider.value
    valueEl.style.cssText = 'width: 28px; text-align: right;'

    slider.addEventListener('input', () => {
      valueEl.textContent = slider.value
    })

    slider.addEventListener('change', () => {
      window.crackling.qualityConfig.continuous[key] = parseFloat(slider.value)
      window.crackling.updateColorFunction()
      refreshTracks()
    })

    row.appendChild(labelEl)
    row.appendChild(slider)
    row.appendChild(valueEl)
    return row
  }

  function makeCheckbox(key, label) {
    const row = document.createElement('label')
    row.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-bottom: 6px; cursor: pointer;'
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.checked = false
    checkbox.addEventListener('change', () => {
      window.crackling.qualityConfig.booleans[key] = checkbox.checked
      window.crackling.updateColorFunction()
      refreshTracks()
    })
    const labelEl = document.createElement('span')
    labelEl.textContent = label
    row.appendChild(checkbox)
    row.appendChild(labelEl)
    return row
  }

  function injectVisibilityPanel() {
    document.querySelectorAll('[data-testid="tracksContainer"]').forEach(container => {
      const viewPaper = container.closest('.MuiPaper-elevation12')
      if (!viewPaper) return
      const siblings = viewPaper.parentNode?.children
      if (!siblings || siblings.length < 2) return
      const belowDiv = siblings[siblings.length - 1]
      if (belowDiv.querySelector('.crispr-visibility-panel')) return

      const panel = document.createElement('div')
      panel.className = 'crispr-visibility-panel'
      panel.style.cssText = `
        padding: 12px 16px; font-family: Roboto, sans-serif; font-size: 13px;
        color: #333; background: #fafafa; border-top: 1px solid #ddd;
        display: flex; gap: 16px; align-items: center;
      `
      const title = document.createElement('div')
      title.textContent = 'Hide guides:'
      title.style.fontWeight = '500'
      panel.appendChild(title)

      const tiers = [
        { key: 'hideRed',    label: 'Poor (red)',        color: '#d32f2f' },
        { key: 'hideOrange', label: 'Moderate (orange)', color: '#f57c00' },
        { key: 'hideGrey',   label: 'Unscored (grey)',   color: '#888'    },
      ]

      tiers.forEach(({ key, label, color }) => {
        const row = document.createElement('label')
        row.style.cssText = 'display: flex; align-items: center; gap: 6px; cursor: pointer;'

        const checkbox = document.createElement('input')
        checkbox.type = 'checkbox'
        checkbox.checked = false
        checkbox.addEventListener('change', () => {
          window.crackling.visibilityConfig[key] = checkbox.checked
          window.crackling.updateVisibility()
          refreshTracks()
        })

        const dot = document.createElement('span')
        dot.style.cssText = `width: 10px; height: 10px; border-radius: 50%; background: ${color}; display: inline-block;`

        const labelEl = document.createElement('span')
        labelEl.textContent = label

        row.appendChild(checkbox)
        row.appendChild(dot)
        row.appendChild(labelEl)
        panel.appendChild(row)
      })

      belowDiv.appendChild(panel)
    })
  }

  function injectLocationPanel() {
    document.querySelectorAll('[data-testid="tracksContainer"]').forEach(container => {
      const viewPaper = container.closest('.MuiPaper-elevation12')
      if (!viewPaper) return
      const siblings = viewPaper.parentNode?.children
      if (!siblings || siblings.length < 2) return
      const belowDiv = siblings[siblings.length - 1]
      if (belowDiv.querySelector('.crispr-location-panel')) return

      const panel = document.createElement('div')
      panel.className = 'crispr-location-panel'
      panel.style.cssText = `
        padding: 12px 16px; font-family: Roboto, sans-serif; font-size: 13px;
        color: #333; background: #fafafa; border-top: 1px solid #ddd;
        display: flex; gap: 12px; align-items: center;
      `

      const title = document.createElement('div')
      title.textContent = 'Location range:'
      title.style.fontWeight = '500'
      panel.appendChild(title)

      const makeNumberInput = (placeholder) => {
        const input = document.createElement('input')
        input.type = 'number'
        input.placeholder = placeholder
        input.min = 0
        input.style.cssText = `
          width: 130px; padding: 4px 8px; border: 1px solid #ccc;
          border-radius: 4px; font-size: 13px; font-family: Roboto, sans-serif;
        `
        return input
      }

      const lowInput  = makeNumberInput('Start (e.g. 100000)')
      const highInput = makeNumberInput('End (e.g. 150000)')

      const separator = document.createElement('span')
      separator.textContent = '–'

      const goBtn = document.createElement('button')
      goBtn.textContent = 'Go'
      goBtn.style.cssText = `
        padding: 4px 12px; background: #5c6bc0; color: white; border: none;
        border-radius: 4px; cursor: pointer; font-size: 13px; font-family: Roboto, sans-serif;
      `

      const resetBtn = document.createElement('button')
      resetBtn.textContent = 'Reset'
      resetBtn.style.cssText = `
        padding: 4px 12px; background: none; color: #5c6bc0; border: 1px solid #5c6bc0;
        border-radius: 4px; cursor: pointer; font-size: 13px; font-family: Roboto, sans-serif;
      `

      goBtn.addEventListener('click', () => {
        const low  = parseInt(lowInput.value)
        const high = parseInt(highInput.value)
        if (isNaN(low) || isNaN(high) || low >= high) {
          alert('Please enter a valid range (start must be less than end)')
          return
        }
        // Navigate viewport to range AND set location filter
        const session = window.JBrowseSession
        if (!session) return
        const view = session.views[0]
        const region = view.displayedRegions[0]
        view.navToLocString(`${region.refName}:${low}..${high}`)
        window.crackling.locationConfig.locationMin = low
        window.crackling.locationConfig.locationMax = high
        window.crackling.updateLocation()
        refreshTracks()
      })

      resetBtn.addEventListener('click', () => {
        lowInput.value  = ''
        highInput.value = ''
        // Reset location filter and navigate back to full chromosome
        window.crackling.locationConfig.locationMin = null
        window.crackling.locationConfig.locationMax = null
        window.crackling.updateLocation()
        const session = window.JBrowseSession
        if (!session) return
        const view = session.views[0]
        const region = view.displayedRegions[0]
        view.navToLocString(`${region.refName}:${region.start}..${region.end}`)
        refreshTracks()
      })

      ;[lowInput, highInput].forEach(input => {
        input.addEventListener('keydown', e => {
          if (e.key === 'Enter') goBtn.click()
        })
      })

      panel.appendChild(lowInput)
      panel.appendChild(separator)
      panel.appendChild(highInput)
      panel.appendChild(goBtn)
      panel.appendChild(resetBtn)
      belowDiv.appendChild(panel)
    })
  }

  function refreshTracks() {
    const session = window.JBrowseSession
    if (!session) return
    setTimeout(() => {
      const view = session.views[0]
      const current = view.bpPerPx
      view.setNewView(current * 1.001, view.offsetPx)
      setTimeout(() => {
        view.setNewView(current, view.offsetPx)
      }, 50)
    }, 100)
  }

  function mountUI() {
    if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return

    const injectUI = () => {
      syncContainerToOverlay()
      setDefaultTracksWindowHeight()
      setDefaultGuideDisplayHeight()
      injectDownloadButton()
      injectSelectedGuideDownloadButton()

      const renamedGuideFields = renameGuideDetailLabels()

      TransformGuides()

      if (renamedGuideFields) {
        reorderGuideDetailRows()
      }

      injectWeightsPanel()
      injectVisibilityPanel()
      injectLocationPanel()
    }

    // Initial setup.
    injectUI()

    // General UI observer.
    const uiObserver = new MutationObserver(() => {
      // Don't immediately rebuild everything. JBrowse often makes
      // several DOM changes during a single update.
      requestAnimationFrame(() => {
        injectDownloadButton()
        injectSelectedGuideDownloadButton()
        injectWeightsPanel()
        injectVisibilityPanel()
        injectLocationPanel()

        const renamedGuideFields = renameGuideDetailLabels()

        if (renamedGuideFields) {
          reorderGuideDetailRows()
        }
      })
    })

    uiObserver.observe(document.body, {
      childList: true,
      subtree: true,
    })

    // Dedicated guide-detail transformation observer.
    const guideObserver = new MutationObserver(() => {
      scheduleGuideTransform()
    })

    guideObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    })
  }

  crackling.mountUI = mountUI

})(window.crackling = window.crackling || {})
