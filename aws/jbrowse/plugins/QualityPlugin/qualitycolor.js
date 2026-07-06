export default class QualityColor {
  name = 'QualityColor'
  version = '1.0.0'
  install() {}
  configure(pluginManager) {

    // Shared state (mutable, updated via BroadcastChannel)
    let activeBooleans = []
    let continuousThresholds = {}
    let hideRed    = false
    let hideOrange = false
    let hideGrey   = false
    let locationMin = null
    let locationMax = null

    // BroadcastChannels (work in both main thread and workers)
    const colorChannel = new BroadcastChannel('crackling-quality')
    colorChannel.onmessage = (event) => {
      activeBooleans       = event.data.activeBooleans
      continuousThresholds = event.data.continuousThresholds
    }

    const visChannel = new BroadcastChannel('crackling-visibility')
    visChannel.onmessage = (event) => {
      hideRed    = event.data.hideRed
      hideOrange = event.data.hideOrange
      hideGrey   = event.data.hideGrey
    }

    const locChannel = new BroadcastChannel('crackling-location')
    locChannel.onmessage = (event) => {
      locationMin = event.data.locationMin
      locationMax = event.data.locationMax
    }

    // Score a single continuous value against its threshold
    // Returns 0 (red), 1 (orange), 2 (green)
    function scoreValue(value, threshold) {
      if (value < threshold) return 0
      const remaining = 100 - threshold
      if (remaining === 0) return 2
      const relativePosition = (value - threshold) / remaining
      if (relativePosition < 0.33) return 1
      return 2
    }

    // Shared color logic
    function getColor(getValue) {
      for (const key of activeBooleans) {
        if (parseFloat(getValue(key)) !== 1) return 'red'
      }
      const activeKeys = Object.keys(continuousThresholds)
      if (activeKeys.length === 0) return 'grey'
      const scores = activeKeys.map(key => {
        const val = parseFloat(getValue(key))
        return isNaN(val) ? 0 : scoreValue(val, continuousThresholds[key])
      })
      if (scores.includes(0)) return 'red'
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length
      if (avg >= 1.5) return 'green'
      return 'orange'
    }

    // Jexl functions
    pluginManager.jexl.addFunction('colorFeature', feature => {
      return getColor(key => feature.get(key))
    })

    pluginManager.jexl.addFunction('showFeature', feature => {
      // Location filter
      if (locationMin !== null && feature.get('start') < locationMin) return 'hide'
      if (locationMax !== null && feature.get('end')   > locationMax) return 'hide'

      const color = getColor(key => feature.get(key))
      if (color === 'red'    && hideRed)    return 'hide'
      if (color === 'orange' && hideOrange) return 'hide'
      if (color === 'grey'   && hideGrey)   return 'hide'
      return 'visible'
    })

    pluginManager.jexl.addFunction('featureId', feature => {
      const uid = feature.get('uniqueId') || ''
      const match = uid.match(/bb-(\d+)/)
      return match ? match[1] : uid
    })

    pluginManager.jexl.addFunction('featureLabel', feature => {
      if (locationMin !== null && feature.start < locationMin) return ''
      if (locationMax !== null && feature.end   > locationMax) return ''
      const color = getColor(key => feature[key])
      if (color === 'red'    && hideRed)    return ''
      if (color === 'orange' && hideOrange) return ''
      if (color === 'grey'   && hideGrey)   return ''
      const uid = feature.uniqueId || ''
      const match = uid.match(/bb-(\d+)/)
      return match ? match[1] : uid
    })

    //  Main thread setup ─
    if (typeof window !== 'undefined') {
      window.crackling = window.crackling || {}

      window.crackling.qualityConfig = {
        continuous: {
          mitOfftargetscore: 0,
          cfdOfftargetscore: 0,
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

      window.crackling.locationConfig = {
        locationMin: null,
        locationMax: null,
      }

      window.crackling.updateColorFunction = () => {
        const { continuous, booleans } = window.crackling.qualityConfig
        colorChannel.postMessage({
          activeBooleans:       Object.entries(booleans).filter(([, v]) => v).map(([k]) => k),
          continuousThresholds: continuous,
        })
      }

      window.crackling.updateVisibility = () => {
        visChannel.postMessage(window.crackling.visibilityConfig)
      }

      window.crackling.updateLocation = () => {
        locChannel.postMessage(window.crackling.locationConfig)
      }
    }
  }
}