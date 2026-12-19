import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { getProfile, updateProfile } from '../../api/profileApi';
import { useAuth } from '../../auth/AuthContext';
import { useTheme } from '../../theme/ThemeContext';
import NemoMascot from '../../components/nemo/NemoMascot';
import OnboardingScreen from '../onboarding/OnboardingScreen';
import StateBanner from '../../components/ui/StateBanner';

const THEME_MODES = [
  { key: 'auto', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

const NOTIFICATION_OPTIONS = [
  { key: 'budget_reminders', label: 'Budget reminders', detail: 'Keep an eye on your monthly limits.' },
  { key: 'savings_reminders', label: 'Savings reminders', detail: 'Gentle nudges toward your goals.' },
  { key: 'spending_alerts', label: 'Spending alerts', detail: 'Stay aware of unusual spending.' },
  { key: 'monthly_summary', label: 'Monthly summary', detail: 'A quick recap of your month.' },
];

function MenuRow({ icon, title, detail, onPress, colors, radii, last = false }) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.menuRow,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
      ]}
      accessibilityRole="button"
    >
      <View style={[styles.menuIcon, { backgroundColor: colors.accentSoft, borderRadius: radii.md }]}>
        <Feather name={icon} size={17} color={colors.accent} />
      </View>
      <View style={styles.menuCopy}>
        <Text style={[styles.menuTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.menuDetail, { color: colors.textSecondary }]} numberOfLines={2}>
          {detail}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function MeScreen({ navigation, route }) {
  const { colors, radii, spacing, mode, setMode } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { user, profile: authProfile, logout, refreshSession } = useAuth();

  const [profile, setProfile] = useState(authProfile || null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [journeyVisible, setJourneyVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState('');
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    age_range: '',
    employment_status: '',
    occupation: '',
  });
  const [notificationModalVisible, setNotificationModalVisible] = useState(false);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [notificationSaveError, setNotificationSaveError] = useState('');
  const [notificationDraft, setNotificationDraft] = useState({});

  const loadProfile = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const data = await getProfile();
      setProfile(data && data.profile ? data.profile : data && typeof data === 'object' ? data : null);
    } catch (err) {
      if (err && err.status === 404) {
        setProfile(authProfile || null);
      } else {
        setError(err && err.message ? err.message : 'Unable to load profile details.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authProfile]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!(route && route.params && route.params.openJourney)) return;
    setJourneyVisible(true);
    navigation.setParams({ openJourney: undefined });
  }, [navigation, route && route.params && route.params.openJourney]);

  const handleSignOut = () => {
    if (signingOut) return;
    Alert.alert(
      'Sign out?',
      'This clears your local session on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            setSigningOut(true);
            try {
              await logout();
            } finally {
              setSigningOut(false);
            }
          },
        },
      ]
    );
  };

  const displayProfile = profile || authProfile || null;
  const completedSectionsValue = displayProfile && displayProfile.onboarding_sections_done;
  const completedSections = Array.isArray(completedSectionsValue)
    ? completedSectionsValue
    : completedSectionsValue && typeof completedSectionsValue === 'object'
      ? Object.entries(completedSectionsValue)
        .filter(([, done]) => done === true)
        .map(([section]) => section)
      : [];

  const journeySections = ['personal', 'income', 'expenses', 'commitments', 'goals'];
  const completedJourneyCount = journeySections.filter((section) => (
    Array.isArray(completedSectionsValue)
      ? completedSectionsValue.includes(section)
      : completedSectionsValue && completedSectionsValue[section] === true
  )).length;
  const displayName = (displayProfile && displayProfile.full_name) ||
    (user && user.full_name) ||
    'Your Nemo account';
  const profileDetails = [
    displayProfile && displayProfile.age_range,
    displayProfile && (displayProfile.occupation || displayProfile.employment_status),
    displayProfile && displayProfile.currency,
  ].filter(Boolean);

  const openProfileEditor = () => {
    setProfileSaveError('');
    setProfileForm({
      full_name: (displayProfile && displayProfile.full_name) || '',
      age_range: (displayProfile && displayProfile.age_range) || '',
      employment_status: (displayProfile && displayProfile.employment_status) || '',
      occupation: (displayProfile && displayProfile.occupation) || '',
    });
    setProfileModalVisible(true);
  };

  const saveProfile = async () => {
    if (profileSaving) return;
    setProfileSaving(true);
    setProfileSaveError('');
    try {
      const saved = await updateProfile(profileForm);
      setProfile(saved && saved.profile ? saved.profile : saved);
      setProfileModalVisible(false);
    } catch (saveError) {
      setProfileSaveError(saveError && saveError.message ? saveError.message : 'Unable to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const openNotificationSettings = () => {
    const savedPreferences = displayProfile && displayProfile.notification_prefs;
    setNotificationDraft(
      NOTIFICATION_OPTIONS.reduce((preferences, option) => ({
        ...preferences,
        [option.key]: Boolean(savedPreferences && savedPreferences[option.key]),
      }), {})
    );
    setNotificationSaveError('');
    setNotificationModalVisible(true);
  };

  const saveNotifications = async () => {
    if (notificationSaving) return;
    setNotificationSaving(true);
    setNotificationSaveError('');
    try {
      const saved = await updateProfile({ notification_prefs: notificationDraft });
      setProfile(saved && saved.profile ? saved.profile : saved);
      setNotificationModalVisible(false);
    } catch (saveError) {
      setNotificationSaveError(saveError && saveError.message
        ? saveError.message
        : 'Unable to save notification preferences.');
    } finally {
      setNotificationSaving(false);
    }
  };

  if (journeyVisible) {
    return (
      <OnboardingScreen
        initialProgress={displayProfile}
        startAtBeginning
        onBack={() => setJourneyVisible(false)}
        onComplete={async (progress) => {
          setJourneyVisible(false);
          setProfile((current) => ({ ...(current || {}), ...(progress || {}) }));
          await loadProfile({ isRefresh: true });
        }}
      />
    );
  }

  const savedJourneyNames = completedSections
    .filter((section) => journeySections.includes(section))
    .map((section) => section.charAt(0).toUpperCase() + section.slice(1));

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: spacing.screen,
          paddingHorizontal: spacing.screen,
          paddingBottom: tabBarHeight + insets.bottom + spacing.scrollBottom,
          gap: spacing.md,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              refreshSession().catch(() => null);
              loadProfile({ isRefresh: true });
            }}
            tintColor={colors.accent}
          />
        }
      >
        {error ? (
          <StateBanner
            tone="error"
            message={error}
            actionLabel="Retry"
            onAction={() => loadProfile()}
          />
        ) : null}

        <LinearGradient
          colors={mode === 'dark' ? ['#0F4A50', '#0B2A30'] : ['#0E7C6B', '#145E56']}
          style={[styles.profileHeader, { borderRadius: radii.lg }]}
        >
          <NemoMascot expression="neutral" size={76} float />
          <View style={styles.profileHeaderCopy}>
            <Text style={styles.profileName} numberOfLines={1}>{displayName}</Text>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {(user && user.email) || 'Email unavailable'}
            </Text>
          </View>
          {loading && !displayProfile ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : null}
        </LinearGradient>

        <View style={[styles.groupCard, { backgroundColor: colors.surface, borderRadius: radii.lg }]}>
          <Text style={[styles.groupTitle, { color: colors.textMuted }]}>YOUR FINANCIAL LIFE</Text>
          <MenuRow
            icon="map"
            title="My Journey"
            detail={`${completedJourneyCount} of 5 steps saved${savedJourneyNames.length ? ` · ${savedJourneyNames.join(', ')}` : ''}`}
            onPress={() => setJourneyVisible(true)}
            colors={colors}
            radii={radii}
          />
          <MenuRow
            icon="user"
            title="Profile"
            detail={profileDetails.length ? profileDetails.join(' · ') : 'Name, age and work details'}
            onPress={openProfileEditor}
            colors={colors}
            radii={radii}
          />
          <Text style={[styles.groupTitle, styles.subgroupTitle, { color: colors.textMuted }]}>FINANCIAL INFO</Text>
          <MenuRow
            icon="credit-card"
            title="Income & spending"
            detail="Transactions, monthly spending and budgets"
            onPress={() => navigation.navigate('Money', { initialSegment: 'transactions' })}
            colors={colors}
            radii={radii}
          />
          <MenuRow
            icon="target"
            title="Savings & goals"
            detail="Review your saved balances and targets"
            onPress={() => navigation.navigate('Goals')}
            colors={colors}
            radii={radii}
          />
          <MenuRow
            icon="file-text"
            title="Statements"
            detail="Import or review a bank statement"
            onPress={() => navigation.navigate('Money', { openStatements: true })}
            colors={colors}
            radii={radii}
          />
          <MenuRow
            icon="bell"
            title="Notifications"
            detail="Reminders and spending alerts"
            onPress={openNotificationSettings}
            colors={colors}
            radii={radii}
          />
          <MenuRow
            icon="message-circle"
            title="Chat history"
            detail="Revisit or delete conversations with Nemo"
            onPress={() => navigation.navigate('Nemo', { openHistory: true })}
            colors={colors}
            radii={radii}
            last
          />
        </View>

        <View style={[styles.groupCard, { backgroundColor: colors.surface, borderRadius: radii.lg }]}>
          <Text style={[styles.groupTitle, { color: colors.textMuted }]}>PREFERENCES & ACCOUNT</Text>
          <Text style={[styles.groupHeading, { color: colors.textPrimary }]}>Appearance</Text>
          <View style={styles.modeRow}>
            {THEME_MODES.map((item) => {
              const active = mode === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setMode(item.key)}
                  style={[
                    styles.modeChip,
                    {
                      backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                      borderColor: active ? colors.accent : colors.border,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <Text style={[styles.modeText, { color: active ? colors.onMint : colors.textSecondary }]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <MenuRow
            icon="shield"
            title="Privacy"
            detail="How Nemo uses your financial information"
            onPress={() => Alert.alert(
              'How Nemo uses your data',
              'The financial details, transactions and statements you choose to add are used to show your summaries, budgets and goals, and to give context to Nemo AI Chat. Review imported statement details before confirming them.'
            )}
            colors={colors}
            radii={radii}
          />
          <MenuRow
            icon="key"
            title="Account"
            detail={`${(user && user.email) || 'Email unavailable'} · Password and data controls`}
            onPress={() => Alert.alert(
              'Account',
              `Signed in as ${(user && user.email) || 'an unavailable email'}.\n\nThe current account API does not provide password changes or account/data deletion. No data will be removed from this screen.`
            )}
            colors={colors}
            radii={radii}
            last
          />
          <Pressable
            disabled={signingOut}
            onPress={handleSignOut}
            style={[
              styles.signOutBtn,
              {
                backgroundColor: colors.dangerSoft,
                borderRadius: radii.md,
                opacity: signingOut ? 0.65 : 1,
              },
            ]}
            accessibilityRole="button"
          >
            {signingOut ? (
              <ActivityIndicator size="small" color={colors.danger} />
            ) : (
              <>
                <Feather name="log-out" size={17} color={colors.danger} />
                <Text style={[styles.signOutText, { color: colors.danger }]}>Log out</Text>
              </>
            )}
          </Pressable>
        </View>

        <Text style={[styles.footerNote, { color: colors.textMuted }]}>
          Nemo helps you understand your money. Check important decisions against your own records.
        </Text>
      </ScrollView>

      <Modal
        visible={profileModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setProfileModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Profile</Text>
            {profileSaveError ? <StateBanner tone="error" message={profileSaveError} /> : null}
            {[
              ['full_name', 'Name', 'Your name'],
              ['age_range', 'Age range', 'e.g. 25–34'],
              ['employment_status', 'Work status', 'Employed, studying, self-employed…'],
              ['occupation', 'Work or occupation', 'e.g. Teacher, designer…'],
            ].map(([field, label, placeholder]) => (
              <View key={field} style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
                <TextInput
                  value={profileForm[field]}
                  onChangeText={(value) => setProfileForm((current) => ({ ...current, [field]: value }))}
                  placeholder={placeholder}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { color: colors.textPrimary, backgroundColor: colors.background, borderColor: colors.border, borderRadius: radii.md }]}
                />
              </View>
            ))}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setProfileModalVisible(false)} style={[styles.modalButton, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}>
                <Text style={[styles.modalButtonText, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveProfile} disabled={profileSaving} style={[styles.modalButton, { backgroundColor: colors.accent, borderRadius: radii.md }]}>
                {profileSaving ? <ActivityIndicator color={colors.onMint} /> : <Text style={[styles.modalButtonText, { color: colors.onMint }]}>Save</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={notificationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNotificationModalVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Notifications</Text>
            <Text style={[styles.menuDetail, { color: colors.textSecondary }]}>
              Choose the reminders you want Nemo to save for your account.
            </Text>
            {notificationSaveError ? <StateBanner tone="error" message={notificationSaveError} /> : null}
            {NOTIFICATION_OPTIONS.map((option, index) => (
              <View
                key={option.key}
                style={[
                  styles.notificationRow,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
                ]}
              >
                <View style={styles.menuCopy}>
                  <Text style={[styles.menuTitle, { color: colors.textPrimary }]}>{option.label}</Text>
                  <Text style={[styles.menuDetail, { color: colors.textSecondary }]}>{option.detail}</Text>
                </View>
                <Switch
                  value={Boolean(notificationDraft[option.key])}
                  onValueChange={(value) => setNotificationDraft((current) => ({ ...current, [option.key]: value }))}
                  trackColor={{ false: colors.border, true: colors.accent }}
                />
              </View>
            ))}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setNotificationModalVisible(false)} style={[styles.modalButton, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}>
                <Text style={[styles.modalButtonText, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveNotifications} disabled={notificationSaving} style={[styles.modalButton, { backgroundColor: colors.accent, borderRadius: radii.md }]}>
                {notificationSaving ? <ActivityIndicator color={colors.onMint} /> : <Text style={[styles.modalButtonText, { color: colors.onMint }]}>Save</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  profileHeader: { minHeight: 128, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileHeaderCopy: { flex: 1, minWidth: 0 },
  profileName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  profileEmail: { color: 'rgba(255,255,255,0.82)', fontSize: 13, marginTop: 4 },
  groupCard: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  groupTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
  subgroupTitle: { marginTop: 12 },
  groupHeading: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  menuRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  menuIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  menuCopy: { flex: 1, gap: 3 },
  menuTitle: { fontSize: 14, fontWeight: '700' },
  menuDetail: { fontSize: 12, lineHeight: 17 },
  modeRow: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  modeChip: { flex: 1, borderWidth: 1, paddingVertical: 8, alignItems: 'center' },
  modeText: { fontSize: 12, fontWeight: '700' },
  signOutBtn: { minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 8 },
  signOutText: { fontSize: 14, fontWeight: '700' },
  footerNote: { fontSize: 11, lineHeight: 16, textAlign: 'center', paddingHorizontal: 12 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: { borderWidth: 1, padding: 18, gap: 12, maxHeight: '90%' },
  modalTitle: { fontSize: 19, fontWeight: '800' },
  fieldGroup: { gap: 5 },
  fieldLabel: { fontSize: 12, fontWeight: '700' },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalButton: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  modalButtonText: { fontSize: 14, fontWeight: '700' },
  notificationRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
});
