import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { getOnboardingProgress } from '../api/onboardingApi';
import MainTabs from './MainTabs';
import OnboardingScreen from '../screens/onboarding/OnboardingScreen';
import NemoMascot from '../components/nemo/NemoMascot';
import StateBanner from '../components/ui/StateBanner';

export default function OnboardingGate() {
  const { colors, radii, spacing } = useTheme();
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [continueWithoutProgress, setContinueWithoutProgress] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getOnboardingProgress()
      .then((result) => {
        if (active) setProgress(result);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError && requestError.message
            ? requestError.message
            : 'Unable to check onboarding progress.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={styles.centered}>
          <NemoMascot state="thinking" expression="thinking" size={80} />
          <ActivityIndicator color={colors.accent} />
          <Text style={[styles.body, { color: colors.textSecondary }]}>Checking your setup…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error && !continueWithoutProgress) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <View style={[styles.errorContent, { padding: spacing.screen }]}>
          <NemoMascot state="thinking" expression="concerned" size={88} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>Couldn’t load your setup status</Text>
          <StateBanner tone="error" message={error} />
          <Pressable
            onPress={() => setAttempt((value) => value + 1)}
            style={[styles.button, { backgroundColor: colors.accent, borderRadius: radii.md }]}
          >
            <Text style={[styles.buttonText, { color: colors.onMint }]}>Retry</Text>
          </Pressable>
          <Pressable
            onPress={() => setContinueWithoutProgress(true)}
            style={[styles.button, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}
          >
            <Text style={[styles.buttonText, { color: colors.textSecondary }]}>Continue to Nemo</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!continueWithoutProgress && progress && progress.onboarding_completed !== true) {
    return (
      <OnboardingScreen
        initialProgress={progress}
        onComplete={(completedProgress) => {
          setProgress({
            ...progress,
            ...(completedProgress || {}),
            onboarding_completed: true,
          });
        }}
      />
    );
  }

  return <MainTabs />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorContent: { flex: 1, justifyContent: 'center', gap: 14 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 14 },
  button: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  buttonText: { fontSize: 14, fontWeight: '700' },
});
