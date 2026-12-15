import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import mobileAds, { TestIds, useInterstitialAd, useRewardedAd } from 'react-native-google-mobile-ads';

import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';

type SdkStatus = 'initializing' | 'ready' | 'error';

/**
 * T0.2 spike screen: proves the AdMob native module works inside an EAS development
 * build. It uses Google's official TEST app/unit ids only (see DECISIONS.md D-15).
 *
 * This is throwaway scaffolding. T5.1 replaces it with the real ads service, and
 * T5.3 puts the UMP consent flow in front of `mobileAds().initialize()` — the
 * library's own rule is consent first, then init.
 *
 * This module imports the native ads library at top level, so it is only loaded
 * when the native module exists. `app/ads-debug.tsx` owns that guard; importing
 * this file in Expo Go would crash with a missing TurboModule.
 */
export default function AdsDebugScreen() {
  const [sdkStatus, setSdkStatus] = useState<SdkStatus>('initializing');
  const [rewardGrants, setRewardGrants] = useState(0);

  useEffect(() => {
    let cancelled = false;
    mobileAds()
      .initialize()
      .then(() => {
        if (!cancelled) setSdkStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setSdkStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const ready = sdkStatus === 'ready';

  const rewarded = useRewardedAd({ adUnitId: TestIds.REWARDED, autoLoad: ready });
  const interstitial = useInterstitialAd({ adUnitId: TestIds.INTERSTITIAL, autoLoad: ready });

  // Count actual reward grants only when the reward flips to earned.
  const lastEarned = useRef(false);
  useEffect(() => {
    if (rewarded.earnedReward && !lastEarned.current) {
      setRewardGrants((count) => count + 1);
    }
    lastEarned.current = rewarded.earnedReward;
  }, [rewarded.earnedReward]);

  // Re-arm after an ad is dismissed so the next press has something to show.
  // `load` has stable identity per the library's v17 hook contract.
  const { load: loadRewarded, status: rewardedStatus } = rewarded;
  useEffect(() => {
    if (rewardedStatus === 'closed') loadRewarded();
  }, [rewardedStatus, loadRewarded]);

  const { load: loadInterstitial, status: interstitialStatus } = interstitial;
  useEffect(() => {
    if (interstitialStatus === 'closed') loadInterstitial();
  }, [interstitialStatus, loadInterstitial]);

  const rewardError =
    rewarded.status === 'error' || rewarded.status === 'no-fill' ? rewarded.error.message : null;
  const interstitialError =
    interstitial.status === 'error' || interstitial.status === 'no-fill'
      ? interstitial.error.message
      : null;

  const rewardRetryable = rewarded.status === 'error' || rewarded.status === 'no-fill';
  const interstitialRetryable =
    interstitial.status === 'error' || interstitial.status === 'no-fill';

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Ads spike</Text>
      <Text style={styles.note}>
        Google test ads only. This screen is T0.2 scaffolding; T5.1 replaces it with the real
        ads manager and consent flow.
      </Text>

      <Text style={styles.status}>SDK: {sdkStatus}</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Rewarded</Text>
        <Text style={styles.status}>status: {rewarded.status}</Text>
        <Text style={styles.status}>
          reward earned: {rewarded.earnedReward ? 'yes' : 'no'}
        </Text>
        <Text style={styles.status}>grants this session: {rewardGrants}</Text>
        {rewardError ? <Text style={styles.error}>{rewardError}</Text> : null}
        <Pressable
          style={[styles.button, rewarded.status !== 'loaded' && styles.buttonDisabled]}
          disabled={rewarded.status !== 'loaded'}
          onPress={() => rewarded.show()}
        >
          <Text style={styles.buttonText}>Show rewarded ad</Text>
        </Pressable>
        {rewardRetryable ? (
          <Pressable style={styles.button} onPress={rewarded.retry}>
            <Text style={styles.buttonText}>Retry rewarded</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Interstitial</Text>
        <Text style={styles.status}>status: {interstitial.status}</Text>
        {interstitialError ? <Text style={styles.error}>{interstitialError}</Text> : null}
        <Pressable
          style={[styles.button, interstitial.status !== 'loaded' && styles.buttonDisabled]}
          disabled={interstitial.status !== 'loaded'}
          onPress={() => interstitial.show()}
        >
          <Text style={styles.buttonText}>Show interstitial</Text>
        </Pressable>
        {interstitialRetryable ? (
          <Pressable style={styles.button} onPress={interstitial.retry}>
            <Text style={styles.buttonText}>Retry interstitial</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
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
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: spacing.sm,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  status: {
    color: colors.textMuted,
    fontSize: 13,
  },
  error: {
    color: colors.warning,
    fontSize: 13,
  },
  button: {
    backgroundColor: colors.poweredDim,
    borderRadius: spacing.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
});
