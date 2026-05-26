(function (CRISPR) {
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
      const features = await CRISPR.queryBigBed(refName, start, end)
      if (features.length === 0) {
        alert(`No features found in ${refName}:${start}-${end}`)
        return
      }
      downloadCsv(featuresToCsv(refName, features), `crispr_${refName}_${start}-${end}.csv`)
    } catch (err) {
      console.error('CRISPR download error:', err)
      alert(`Download failed: ${err.message}`)
    }
  }

  CRISPR.handleDownload = handleDownload
  CRISPR.getVisibleRegion = getVisibleRegion

})(window.CRISPR = window.CRISPR || {})