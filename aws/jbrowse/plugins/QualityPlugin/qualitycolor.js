export default class QualityColor {
  name = 'QualityColor'
  version = '1.0.0'
  install() {}
  configure(pluginManager) {

    // ── Shared state (mutable, updated via BroadcastChannel) ──────────────────
    let activeBooleans = []
    let activeContinuous = []
    let hideRed    = false
    let hideOrange = false
    let hideGrey   = false

    // ── BroadcastChannels (work in both main thread and workers) ─────────────
    const colorChannel = new BroadcastChannel('crispr-quality')
    colorChannel.onmessage = (event) => {
      activeBooleans  = event.data.activeBooleans
      activeContinuous = event.data.activeContinuous
    }

    const visChannel = new BroadcastChannel('crispr-visibility')
    visChannel.onmessage = (event) => {
        hideRed    = event.data.hideRed
        hideOrange = event.data.hideOrange
        hideGrey   = event.data.hideGrey
    }

    // ── Shared color logic ────────────────────────────────────────────────────
    function getColor(feature) {
      for (const key of activeBooleans) {
        if (parseFloat(feature.get(key)) !== 1) return 'red'
      }
      if (activeContinuous.length === 0) {
        if (activeBooleans.length > 0) return 'green'
        
        return 'grey'
      }
      let sum = 0, count = 0
      for (const key of activeContinuous) {
        const val = parseFloat(feature.get(key))
        if (!isNaN(val)) { sum += val; count++ }
      }
      if (count === 0) return 'grey'
      const avg = sum / count
      if (avg >= 67) return 'green'
      if (avg >= 34) return 'orange'
      return 'red'
    }

    // ── Jexl functions ────────────────────────────────────────────────────────
    pluginManager.jexl.addFunction('colorFeature', feature => {
      return getColor(feature)
    })

    pluginManager.jexl.addFunction('showFeature', feature => {
        const color = getColor(feature)
        if (color === 'red'    && hideRed)    return 'hide'
        if (color === 'orange' && hideOrange) return 'hide'
        if (color === 'grey'   && hideGrey)   return 'hide'
        return 'visible'
    })

    pluginManager.jexl.addFunction('featureId', feature => {
        const uid = feature.get('uniqueId') || ''
        // Extract just the number after "bb-"
        const match = uid.match(/bb-(\d+)/)
        return match ? match[1] : uid
    })

    // ── Main thread setup ─────────────────────────────────────────────────────
    if (typeof window !== 'undefined') {
      window.crackling = window.crackling || {}

      window.crackling.qualityConfig = {
        continuous: {
          mitOfftargetscore: false,
          cfdOfftargetscore: false,
        },
        booleans: {
          passedOffTargetScore:       false,
          passedBowtie:               false,
          acceptedBySgRnaScorer:      false,
          acceptedByMm10db:           false,
          passedSecondaryStructure:   false,
          passedG20:                  false,
          passedTTTT:                 false,
          passedATPercent:            false,
        }
      }

      window.crackling.visibilityConfig = {
        hideRed:    false,
        hideOrange: false,
        hideGrey:   false,
      }

      window.crackling.updateColorFunction = () => {
        const { continuous, booleans } = window.crackling.qualityConfig
        colorChannel.postMessage({
          activeBooleans:  Object.entries(booleans).filter(([, v]) => v).map(([k]) => k),
          activeContinuous: Object.entries(continuous).filter(([, v]) => v).map(([k]) => k),
        })
      }

      window.crackling.updateVisibility = () => {
        visChannel.postMessage(window.crackling.visibilityConfig)
      }
    }
  }
}