// Keeps release builds unshrunk (R8 off), as they were up to Expo SDK 57.
// Expo SDK 58 turned on R8 (android.enableMinifyInReleaseBuilds=true) for release builds. R8 strips and renames code
// that native modules only reach by name at runtime, which crashed the app on launch, so it stays off.
const { withGradleProperties } = require("expo/config-plugins");

const PROPERTIES = {
  "android.enableMinifyInReleaseBuilds": "false",
  "android.enableShrinkResourcesInReleaseBuilds": "false",
};

module.exports = function withReleaseCodeKeep(config) {
  return withGradleProperties(config, (cfg) => {
    for (const [key, value] of Object.entries(PROPERTIES)) {
      const existing = cfg.modResults.find((item) => item.type === "property" && item.key === key);
      if (existing) existing.value = value;
      else cfg.modResults.push({ type: "property", key, value });
    }
    return cfg;
  });
};
