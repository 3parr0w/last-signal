/**
 * Reanimated 4 runs its worklet transform through `react-native-worklets`, and the
 * plugin has to be the last entry in the plugin list. Without it, worklets silently
 * run on the JS thread and `useAnimatedStyle` animations stutter.
 */
module.exports = function (api) {
  api.cache(true);

  return {
    presets: ['babel-preset-expo'],
    plugins: ['react-native-worklets/plugin'],
  };
};
