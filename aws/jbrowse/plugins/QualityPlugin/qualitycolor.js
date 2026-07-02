export default class QualityColor {
  name = 'QualityColor'
  version = '1.0.0'
  install() {}
  configure(pluginManager) {
    let activeBooleans = []
    let activeContinuous = []

    const channel = new BroadcastChannel('crispr-quality')
    channel.onmessage = (event) => {
      activeBooleans = event.data.activeBooleans
      activeContinuous = event.data.activeContinuous
      console.log('Received config:', activeBooleans, activeContinuous)
    }

    pluginManager.jexl.addFunction('colorFeature', feature => {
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
    })

    if (typeof window !== 'undefined') {
      window.CRISPR = window.CRISPR || {}
      window.CRISPR.qualityConfig = {
        continuous: { mitOfftargetscore: false, cfdOfftargetscore: false },
        booleans: {
          passedOffTargetScore: false, passedBowtie: false,
          acceptedBySgRnaScorer: false, acceptedByMm10db: false,
          passedSecondaryStructure: false, passedG20: false,
          passedTTTT: false, passedATPercent: false,
        }
      }

      window.CRISPR.updateColorFunction = () => {
        const { continuous, booleans } = window.CRISPR.qualityConfig
        const data = {
          activeBooleans: Object.entries(booleans).filter(([,v]) => v).map(([k]) => k),
          activeContinuous: Object.entries(continuous).filter(([,v]) => v).map(([k]) => k),
        }
        console.log('Broadcasting:', data)
        channel.postMessage(data)
      }
    }
  }
}