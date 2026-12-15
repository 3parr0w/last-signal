import { lazy, Suspense } from 'react';
import { StyleSheet, Text, TurboModuleRegistry, View } from 'react-native';

import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/spacing';

/**
 * Guard for the T0.2 ads spike. The native AdMob module only exists in the EAS
 * development build; Expo Go does not ship it. Importing the JS library there
 * throws at module load time (TurboModuleRegistry.getEnforcing), which would also
 * crash the router's dev-time route validation for every screen. So the screen
 * itself is loaded lazily, and only when the native module is actually present.
 */
const hasAdsNativeModule = TurboModuleRegistry.get('RNGoogleMobileAdsModule') != null;

const AdsDebugScreen = hasAdsNativeModule
  ? lazy(() => import('../src/features/ads/AdsDebugScreen'))
  : null;

export default function AdsDebugRoute() {
  if (!AdsDebugScreen) {
    return (
      <View style={styles.root}>
        <Text style={styles.heading}>Ads spike unavailable</Text>
        <Text style={styles.note}>
          react-native-google-mobile-ads is a native module that Expo Go does not include. Run
          the project as the EAS development build (npm start, then open it from the dev
          client) to use this screen; the rest of the app works here.
        </Text>
      </View>
    );
  }

  return (
    <Suspense fallback={<View style={styles.root} />}>
      <AdsDebugScreen />
    </Suspense>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.background,
  },
  heading: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '600',
  },
  note: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
});
