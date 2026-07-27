(function () {

  class StartUpPlugin {

    name = 'StartUpPlugin'

    install(pluginManager) {

      pluginManager.addToExtensionPoint(
        'CreateView',
        (viewTypes) => {

          return viewTypes.filter(
            viewType =>
              viewType.type === 'LinearGenomeView'
          )

        },
      )

    }

    configure() {}

  }


  globalThis.JBrowsePluginStartUpPlugin = {
    default: StartUpPlugin,
  }

})()