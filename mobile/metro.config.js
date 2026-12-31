const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// The code the app shares with the site lives beside it, in /shared. It uses
// the app's own packages, so the site doesn't have to be installed.
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../shared")];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];

module.exports = config;
