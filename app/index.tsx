import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/spacing';

/**
 * T0.1 placeholder screen. It exists to prove the shell boots in a dark theme on
 * a phone; the real screens arrive in Phase 3 (T3.4) and Phase 4 (T4.2).
 */
export default function PlaceholderScreen() {
  return (
    <View style={styles.root}>
      <View style={styles.node} />
      <Text style={styles.title}>THE LAST SIGNAL</Text>
      <Text style={styles.caption}>scaffold · phase 0</Text>
      {__DEV__ ? (
        <>
          <Link href="/ads-debug" style={styles.link}>
            Open ads debug screen
          </Link>
          <Link href="/audio-debug" style={styles.link}>
            Open audio &amp; haptics debug screen
          </Link>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    backgroundColor: colors.background,
  },
  node: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.powered,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: 4,
  },
  caption: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1,
  },
  link: {
    color: colors.powered,
    fontSize: 13,
    marginTop: spacing.lg,
  },
});
