// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// The ONNX model and the large JSON data files (shipped renamed to .bin) are
// bundled as assets, not parsed into the JS bundle (Tilawi README recommendation).
for (const ext of ['onnx', 'bin']) {
  if (!config.resolver.assetExts.includes(ext)) config.resolver.assetExts.push(ext);
}

module.exports = config;
