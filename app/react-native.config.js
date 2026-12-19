// onnxruntime-react-native ships a legacy unimodule.json, so Expo SDK 54 autolinking
// treats it as an Expo module and skips React Native linking on Android
// (NativeModules.Onnxruntime is then null). Pointing the RN CLI config at its
// android folder makes autolinking register OnnxruntimePackage.
// See @tilawi/react-native-quran-asr README and microsoft/onnxruntime#29004.
module.exports = {
  dependencies: {
    'onnxruntime-react-native': { platforms: { android: { sourceDir: 'android' } } },
  },
};
