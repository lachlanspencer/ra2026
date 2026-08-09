(function (crackling) {
  const CSV_HEADERS = [
    'seq','sgrnascorer2score','header','start','end','strand','isUnique',
    'passedG20','passedTTTT','passedATPercent','passedSecondaryStructure',
    'ssL1','ssStructure','ssEnergy','acceptedByMm10db','acceptedBySgRnaScorer',
    'consensusCount','passedBowtie','passedOffTargetScore','AT',
    'bowtieChr','bowtieStart','bowtieEnd','mitOfftargetscore',
    'cfdOfftargetscore','passedAvoidLeadingT',
  ]

  function getVisibleRegion() {
    const session = window.JBrowseSession
    if (!session) throw new Error('JBrowseSession not available')
    const view = session.views[0]
    if (!view) throw new Error('No views found')
    const { displayedRegions, offsetPx, bpPerPx } = view
    const region = displayedRegions[0]
    const viewportPx = document.querySelector('.MuiToolbar-root')?.clientWidth || 1000
    const visStart = Math.max(region.start, region.start + Math.round(offsetPx * bpPerPx))
    const visEnd   = Math.min(region.end,   region.start + Math.round((offsetPx + viewportPx) * bpPerPx))
    return { refName: region.refName, start: visStart, end: visEnd }
  }

  function getBigBedUrl() {
    const session = window.JBrowseSession
    if (!session) throw new Error('JBrowseSession not available')
    const view = session.views[0]
    if (!view) throw new Error('No views found')

    const bigBedTracks = (view.tracks || []).filter(t => {
      try {
        const snapshot = JSON.parse(JSON.stringify(t.configuration?.adapter))
        return snapshot?.type === 'BigBedAdapter'
      } catch {
        return false
      }
    })

    if (bigBedTracks.length === 0) {
      throw new Error('No BigBed track found in the current view')
    }
    if (bigBedTracks.length > 1) {
      throw new Error(
        'Multiple BigBed tracks found in the current view; unable to determine which one to download from'
      )
    }

    let adapterSnapshot
    try {
      adapterSnapshot = JSON.parse(JSON.stringify(bigBedTracks[0].configuration.adapter))
    } catch (err) {
      throw new Error(`Failed to read BigBed track configuration: ${err.message}`)
    }

    const uri = adapterSnapshot?.bigBedLocation?.uri
    if (!uri) throw new Error('BigBed track found but has no bigBedLocation.uri configured')
    return uri
  }

  function featuresToCsv(refName, features) {
    const rows = [CSV_HEADERS.join(',')]
    for (const f of features) {
      const cols = (f.rest || '').split('\t')
      const rowValues = [
        cols[0]  ?? '',   // seq
        cols[3]  ?? '',   // sgrnascorer2score
        refName,          // header
        f.start,          // start
        f.end,            // end
        cols[2]  ?? '',   // strand
        cols[4]  ?? '',   // isUnique
        cols[5]  ?? '',   // passedG20
        cols[6]  ?? '',   // passedTTTT
        cols[7]  ?? '',   // passedATPercent
        cols[8]  ?? '',   // passedSecondaryStructure
        cols[9]  ?? '',   // ssL1
        cols[10] ?? '',   // ssStructure
        cols[11] ?? '',   // ssEnergy
        cols[12] ?? '',   // acceptedByMm10db
        cols[13] ?? '',   // acceptedBySgRnaScorer
        cols[14] ?? '',   // consensusCount
        cols[15] ?? '',   // passedBowtie
        cols[16] ?? '',   // passedOffTargetScore
        cols[17] ?? '',   // AT
        cols[18] ?? '',   // bowtieChr
        cols[19] ?? '',   // bowtieStart
        cols[20] ?? '',   // bowtieEnd
        cols[21] ?? '',   // mitOfftargetscore
        cols[22] ?? '',   // cfdOfftargetscore
        cols[23] ?? '',   // passedAvoidLeadingT
      ]
      const escaped = rowValues.map(v => {
        const s = String(v ?? '')
        return s.includes(',') || s.includes('"') || s.includes('\n')
          ? `"${s.replace(/"/g, '""')}"` : s
      })
      rows.push(escaped.join(','))
    }
    return rows.join('\n')
  }

  function downloadCsv(csv, filename) {
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleDownload() {
    try {
      const { refName, start, end } = getVisibleRegion()
      const bigBedUrl = getBigBedUrl()
      const features = await crackling.queryBigBed(bigBedUrl, refName, start, end)

      if (features.length === 0) {
        alert(`No features found in ${refName}:${start}-${end}`)
        return
      }

      // Filter based on current visibility settings
      const visible = features.filter(f => {
        const color = getFeatureColor(f)
        if (color === 'red'    && window.crackling.visibilityConfig.hideRed)    return false
        if (color === 'orange' && window.crackling.visibilityConfig.hideOrange) return false
        if (color === 'grey'   && window.crackling.visibilityConfig.hideGrey)   return false
        return true
      })

      if (visible.length === 0) {
        alert(`No visible features in ${refName}:${start}-${end} with current filters`)
        return
      }

      downloadCsv(featuresToCsv(refName, visible), `crispr_${refName}_${start}-${end}.csv`)
    } catch (err) {
      console.error('crackling download error:', err)
      alert(`Download failed: ${err.message}`)
    }
  }

  // JBrowse's feature-details widget shows genomic coordinates but does not
  // expose its Feature object to this plain JavaScript plugin. Re-read the
  // one guide at those coordinates from the track and require an unambiguous
  // match before downloading it.
  async function handleSelectedGuideDownload({ refName, start, end }) {
    try {
      if (!refName || !Number.isFinite(start) || !Number.isFinite(end)) {
        throw new Error('The selected guide has no usable coordinates')
      }

      const bigBedUrl = getBigBedUrl()
      // Query one base either side as a safeguard for a details panel that
      // displays the start in 1-based coordinates.
      const features = await crackling.queryBigBed(
        bigBedUrl,
        refName,
        Math.max(0, start - 1),
        end + 1,
      )
      const matches = features.filter(feature =>
        (feature.start === start && feature.end === end) ||
        (feature.start + 1 === start && feature.end === end)
      )

      if (matches.length === 0) {
        throw new Error(`No guide found at ${refName}:${start}-${end}`)
      }
      if (matches.length > 1) {
        throw new Error(
          `More than one guide was found at ${refName}:${start}-${end}; unable to identify the selected guide`,
        )
      }

      const feature = matches[0]
      downloadCsv(
        featuresToCsv(refName, [feature]),
        `crispr_${refName}_${feature.start}-${feature.end}.csv`,
      )
    } catch (err) {
      console.error('selected guide download error:', err)
      alert(`Guide download failed: ${err.message}`)
    }
  }

  function getFeatureColor(f) {
    const config = window.crackling.qualityConfig
    if (!config) return 'grey'

    const cols = (f.rest || '').split('\t')
    const fieldIndex = {
      passedG20:                5,
      passedTTTT:               6,
      passedATPercent:          7,
      passedSecondaryStructure: 8,
      acceptedByMm10db:         12,
      acceptedBySgRnaScorer:    13,
      passedBowtie:             15,
      passedOffTargetScore:     16,
      mitOfftargetscore:        21,
      cfdOfftargetscore:        22,
    }

    // Boolean check
    for (const [key, included] of Object.entries(config.booleans)) {
      if (!included) continue
      const idx = fieldIndex[key]
      if (idx === undefined) continue
      if (parseFloat(cols[idx]) !== 1) return 'red'
    }

    // Continuous average
    const activeContinuous = Object.entries(config.continuous).filter(([, v]) => v).map(([k]) => k)
    if (activeContinuous.length === 0) {
      const hasActiveBooleans = Object.values(config.booleans).some(v => v)
      return hasActiveBooleans ? 'green' : 'grey'
    }

    let sum = 0, count = 0
    for (const key of activeContinuous) {
      const idx = fieldIndex[key]
      if (idx === undefined) continue
      const val = parseFloat(cols[idx])
      if (!isNaN(val)) { sum += val; count++ }
    }

    if (count === 0) return 'grey'
    const avg = sum / count
    if (avg >= 67) return 'green'
    if (avg >= 34) return 'orange'
    return 'red'
  }

  crackling.handleDownload = handleDownload
  crackling.handleSelectedGuideDownload = handleSelectedGuideDownload
  crackling.getVisibleRegion = getVisibleRegion
  crackling.getBigBedUrl = getBigBedUrl

})(window.crackling = window.crackling || {})
