const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins')

function withCleartext(config) {
  return withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults)
    application.$['android:usesCleartextTraffic'] = 'true'
    return mod
  })
}

module.exports = withCleartext
