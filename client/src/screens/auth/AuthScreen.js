import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppCard from '../../components/ui/AppCard';
import NemoMascot from '../../components/nemo/NemoMascot';
import StateBanner from '../../components/ui/StateBanner';
import { useAuth } from '../../auth/AuthContext';
import { useTheme } from '../../theme/ThemeContext';

export default function AuthScreen() {
  const { colors, radii, spacing } = useTheme();
  const { authError, login, signup } = useAuth();
  const [isSignup, setIsSignup] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (isSignup) {
        const result = await signup(email.trim(), password, fullName);
        if (!(result && result.session && result.session.access_token)) {
          setNotice('Account created. Check your email to confirm it, then sign in.');
        }
      } else {
        await login(email.trim(), password);
      }
    } catch (requestError) {
      setError(
        requestError && requestError.message
          ? requestError.message
          : 'Unable to authenticate. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.content, { paddingHorizontal: spacing.screen, paddingVertical: spacing.md }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.heading}>
            <NemoMascot expression="curious" size={96} style={styles.mascot} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>Nemo Finance</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Sign in to view your verified financial summary.
            </Text>
          </View>

        <AppCard style={styles.form}>
          <Text style={[styles.formTitle, { color: colors.textPrimary }]}>
            {isSignup ? 'Create your account' : 'Welcome back'}
          </Text>

          {authError ? <StateBanner tone="warning" message={authError} /> : null}
          {error ? <StateBanner tone="error" message={error} /> : null}
          {notice ? <StateBanner tone="success" message={notice} /> : null}

          {isSignup ? (
            <>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Full name (optional)</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
                placeholder="Your name"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    color: colors.textPrimary,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    borderRadius: radii.md,
                  },
                ]}
              />
            </>
          ) : null}

          <Text style={[styles.label, { color: colors.textSecondary }]}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                borderColor: colors.border,
                backgroundColor: colors.background,
                borderRadius: radii.md,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.textSecondary }]}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            secureTextEntry
            placeholder="At least 8 characters"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                borderColor: colors.border,
                backgroundColor: colors.background,
                borderRadius: radii.md,
              },
            ]}
          />

          <Pressable
            disabled={submitting}
            onPress={handleSubmit}
            style={[
              styles.submit,
              {
                backgroundColor: colors.accent,
                borderRadius: radii.md,
                opacity: submitting ? 0.65 : 1,
              },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color={colors.onMint} />
            ) : (
              <Text style={[styles.submitText, { color: colors.onMint }]}>
                {isSignup ? 'Create Account' : 'Sign In'}
              </Text>
            )}
          </Pressable>

          <Pressable
            disabled={submitting}
            onPress={() => {
              setIsSignup((current) => !current);
              setError('');
              setNotice('');
            }}
            style={styles.toggle}
          >
            <Text style={[styles.toggleText, { color: colors.accent }]}>
              {isSignup ? 'Already have an account? Sign in' : 'New to Nemo? Create an account'}
            </Text>
          </Pressable>
        </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', gap: 20 },
  heading: { gap: 6 },
  mascot: { alignSelf: 'center' },
  title: { fontSize: 28, fontWeight: '800' },
  subtitle: { fontSize: 14, lineHeight: 20 },
  form: { gap: 10 },
  formTitle: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 },
  submit: { minHeight: 46, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  submitText: { fontSize: 14, fontWeight: '700' },
  toggle: { alignItems: 'center', paddingVertical: 6 },
  toggleText: { fontSize: 13, fontWeight: '600' },
});
