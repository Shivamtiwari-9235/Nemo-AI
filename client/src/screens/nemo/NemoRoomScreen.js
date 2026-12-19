import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import {
  listConversations,
  getConversation,
  sendChatMessage,
  deleteConversation,
} from '../../api/chatApi';
import { useTheme } from '../../theme/ThemeContext';
import NemoMascot from '../../components/nemo/NemoMascot';
import useAudioTranscription from '../../hooks/useAudioTranscription';
import AppCard from '../../components/ui/AppCard';
import StateBanner from '../../components/ui/StateBanner';
import { getSetupTasks } from '../dashboard/homeDashboardHelpers';
import { formatMonth } from '../../utils/formatters';

const MAX_MESSAGE_LENGTH = 2000;

function formatTimestamp(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getMascotExpression({ loadingConvo, sending, error, empty }) {
  if (sending || loadingConvo || error) return 'thinking';
  if (empty) return 'curious';
  return 'neutral';
}

function renderAssistantInlineText(text) {
  const parts = [];
  const boldPattern = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match;

  while ((match = boldPattern.exec(text)) !== null) {
    const regularText = text.slice(lastIndex, match.index).replace(/\*/g, '');
    if (regularText) parts.push(regularText);
    parts.push(
      <Text key={`bold-${match.index}`} style={styles.assistantBold}>
        {match[1].replace(/\*/g, '')}
      </Text>
    );
    lastIndex = boldPattern.lastIndex;
  }

  const remainingText = text.slice(lastIndex).replace(/\*/g, '');
  if (remainingText) parts.push(remainingText);
  return parts;
}

function AssistantMessage({ content, color, spacing }) {
  const lines = String(content || '').split(/\r?\n/);
  return (
    <View>
      {lines.map((line, index) => {
        const bullet = /^\s*[*-]\s+/.exec(line);
        const lineText = bullet ? line.slice(bullet[0].length) : line;
        const children = renderAssistantInlineText(lineText);
        if (bullet) {
          return (
            <View key={`line-${index}`} style={styles.assistantBulletRow}>
              <Text style={[styles.bubbleText, { color, marginRight: spacing.xs }]}>•</Text>
              <Text style={[styles.bubbleText, styles.assistantBulletContent, { color }]}>
                {children}
              </Text>
            </View>
          );
        }
        return (
          <Text key={`line-${index}`} style={[styles.bubbleText, { color }]}>
            {children.length ? children : ' '}
          </Text>
        );
      })}
    </View>
  );
}

export default function NemoRoomScreen({ navigation, route }) {
  const { colors, radii, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const scrollRef = useRef(null);
  const activeConvoIdRef = useRef(null);
  const openRequestSeqRef = useRef(0);
  const sendRequestSeqRef = useRef(0);

  // Conversation list state
  const [conversations, setConversations] = useState([]);
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  // Active conversation state
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConvo, setLoadingConvo] = useState(false);
  const [convoError, setConvoError] = useState('');

  // Composer / sending state
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [failedMessage, setFailedMessage] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [replyMascotState, setReplyMascotState] = useState(null);
  const replyAnimationTimerRef = useRef(null);
  const voiceBaseDraftRef = useRef('');

  const [lastMeta, setLastMeta] = useState(null); // { provider, verified_context_month, data_gaps }

  const applySpeechDraft = useCallback((transcript) => {
    const prefix = voiceBaseDraftRef.current;
    setDraft(`${prefix}${prefix ? ' ' : ''}${transcript}`.slice(0, MAX_MESSAGE_LENGTH));
    setSendError('');
  }, []);
  const speech = useAudioTranscription(applySpeechDraft);

  useEffect(() => () => {
    speech.abort();
    if (replyAnimationTimerRef.current) clearTimeout(replyAnimationTimerRef.current);
  }, [speech.abort]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      if (scrollRef.current && typeof scrollRef.current.scrollToEnd === 'function') {
        scrollRef.current.scrollToEnd({ animated: true });
      }
    }, 60);
  }, []);

  const fetchConversations = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setHistoryLoading(true);
    }
    setHistoryError('');
    try {
      const data = await listConversations();
      setConversations(Array.isArray(data) ? data : []);
    } catch (err) {
      setHistoryError(err && err.message ? err.message : 'Unable to load conversation history.');
    } finally {
      setHistoryLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    activeConvoIdRef.current = activeConversation && activeConversation.id ? activeConversation.id : null;
  }, [activeConversation]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (!(route && route.params && route.params.openHistory)) return;
    setHistoryModalVisible(true);
    fetchConversations();
    navigation.setParams({ openHistory: undefined });
  }, [fetchConversations, navigation, route && route.params && route.params.openHistory]);

  const openConversation = useCallback(async (convoId) => {
    if (!convoId || sending) return;
    const reqId = openRequestSeqRef.current + 1;
    openRequestSeqRef.current = reqId;
    setLoadingConvo(true);
    setConvoError('');
    setSendError('');
    setFailedMessage(null);
    setHistoryModalVisible(false);
    try {
      const data = await getConversation(convoId);
      // Ignore stale responses if another open/new conversation action started later
      if (openRequestSeqRef.current !== reqId) return;
      const nextConvo = data && data.conversation ? data.conversation : null;
      activeConvoIdRef.current = nextConvo && nextConvo.id ? nextConvo.id : null;
      setActiveConversation(nextConvo);
      setMessages(data && Array.isArray(data.messages) ? data.messages : []);
      setLastMeta(null);
      setConvoError('');
      setSendError('');
      setFailedMessage(null);
      scrollToBottom();
    } catch (err) {
      if (openRequestSeqRef.current !== reqId) return;
      setConvoError(err && err.message ? err.message : 'Unable to open conversation.');
    } finally {
      if (openRequestSeqRef.current === reqId) {
        setLoadingConvo(false);
      }
    }
  }, [scrollToBottom, sending]);

  const startNewConversation = () => {
    if (sending) return;
    speech.abort();
    setReplyMascotState(null);
    if (replyAnimationTimerRef.current) clearTimeout(replyAnimationTimerRef.current);
    openRequestSeqRef.current += 1;
    activeConvoIdRef.current = null;
    setLoadingConvo(false);
    setActiveConversation(null);
    setMessages([]);
    setConvoError('');
    setSendError('');
    setFailedMessage(null);
    setLastMeta(null);
    setHistoryModalVisible(false);
  };

  const confirmDeleteConversation = (convo) => {
    if (!convo || !convo.id) return;
    Alert.alert(
      'Delete conversation?',
      `Remove "${convo.title || 'this conversation'}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteConversation(convo.id);
              if (activeConversation && activeConversation.id === convo.id) {
                startNewConversation();
              }
              await fetchConversations();
            } catch (err) {
              setHistoryError(err && err.message ? err.message : 'Unable to delete conversation.');
            }
          },
        },
      ]
    );
  };

  const handleSend = async (textOverride = null) => {
    if (sending) return;
    const rawText = typeof textOverride === 'string' ? textOverride : draft;
    const trimmed = rawText.trim();
    if (!trimmed) {
      setSendError('Enter a message before sending.');
      return;
    }
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setSendError(`Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    const reqId = sendRequestSeqRef.current + 1;
    sendRequestSeqRef.current = reqId;
    const initiatingConvoId = activeConvoIdRef.current;

    speech.abort();
    setSending(true);
    setSendError('');
    setFailedMessage(null);

    const payload = { message: trimmed };
    if (initiatingConvoId) {
      payload.conversation_id = initiatingConvoId;
    }

    try {
      const result = await sendChatMessage(payload);
      // Only apply response if this is still the latest send for the initiating conversation
      if (sendRequestSeqRef.current !== reqId) return;
      if (activeConvoIdRef.current !== initiatingConvoId) return;

      if (result && result.conversation) {
        activeConvoIdRef.current = result.conversation.id || initiatingConvoId;
        setActiveConversation(result.conversation);
      }
      const nextEntries = [];
      if (result && result.user_message) nextEntries.push(result.user_message);
      if (result && result.assistant_message) nextEntries.push(result.assistant_message);
      if (nextEntries.length > 0) {
        setMessages((prev) => [...prev, ...nextEntries]);
      }
      setLastMeta({
        provider: result && result.provider ? result.provider : null,
        verified_context_month:
          result && result.verified_context_month ? result.verified_context_month : null,
        data_gaps: Array.isArray(result && result.data_gaps) ? result.data_gaps : [],
      });
      setReplyMascotState('speaking');
      if (replyAnimationTimerRef.current) clearTimeout(replyAnimationTimerRef.current);
      replyAnimationTimerRef.current = setTimeout(() => {
        setReplyMascotState('happy');
        replyAnimationTimerRef.current = setTimeout(() => setReplyMascotState(null), 650);
      }, 500);
      if (typeof textOverride !== 'string') {
        setDraft('');
      }
      await fetchConversations();
      scrollToBottom();
    } catch (err) {
      if (sendRequestSeqRef.current !== reqId) return;
      if (activeConvoIdRef.current !== initiatingConvoId) return;
      // Keep the user's message so they can retry without losing it
      setFailedMessage(trimmed);
      if (typeof textOverride !== 'string') {
        setDraft(trimmed);
      }
      setSendError(err && err.message ? err.message : 'Unable to send message. Tap retry to try again.');
    } finally {
      if (sendRequestSeqRef.current === reqId) {
        setSending(false);
      }
    }
  };

  const mascotExpression = getMascotExpression({
    loadingConvo,
    sending,
    error: convoError || sendError,
    empty: messages.length === 0,
  });
  const mascotMotionState = speech.isListening
    ? 'listening'
    : speech.status === 'processing' || sending || loadingConvo
      ? 'thinking'
      : replyMascotState || 'idle';
  const mascotAppearance = replyMascotState === 'happy'
    ? 'happy'
    : replyMascotState === 'speaking'
      ? 'neutral'
      : mascotExpression;

  const handleMicrophonePress = () => {
    if (speech.isListening) {
      speech.stop();
      return;
    }
    if (speech.status === 'processing') return;
    Keyboard.dismiss();
    voiceBaseDraftRef.current = draft.trim();
    speech.clear();
    speech.start();
  };

  const dataGaps = lastMeta && Array.isArray(lastMeta.data_gaps) ? lastMeta.data_gaps : [];
  const friendlyDataGaps = getSetupTasks(dataGaps).map((task) => task.label);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
      {/* Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}
      >
        <View style={styles.headerLeft}>
          <NemoMascot
            expression={mascotAppearance}
            state={mascotMotionState}
            size="sm"
            float={false}
          />
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
              {activeConversation && activeConversation.title
                ? activeConversation.title
                : 'Nemo Room'}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
              {lastMeta && lastMeta.verified_context_month
                ? `Grounded on ${formatMonth(lastMeta.verified_context_month)} data`
                : 'Explains verified figures only · Read-only'}
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            disabled={sending}
            onPress={() => {
              fetchConversations();
              setHistoryModalVisible(true);
            }}
            style={[
              styles.headerBtn,
              {
                borderColor: colors.border,
                backgroundColor: colors.background,
                borderRadius: radii.pill,
                opacity: sending ? 0.55 : 1,
              },
            ]}
          >
            <Text style={[styles.headerBtnText, { color: colors.textPrimary }]}>History</Text>
          </Pressable>
          <Pressable
            disabled={sending}
            onPress={startNewConversation}
            style={[
              styles.headerBtn,
              {
                borderColor: colors.accent,
                backgroundColor: colors.accentSoft,
                borderRadius: radii.pill,
                opacity: sending ? 0.55 : 1,
              },
            ]}
          >
            <Text style={[styles.headerBtnText, { color: colors.accent }]}>New</Text>
          </Pressable>
        </View>
      </View>

      {/* Banners */}
      {convoError ? (
        <View style={styles.bannerPad}>
          <StateBanner tone="error" message={convoError} />
        </View>
      ) : null}

      {sendError ? (
        <View style={styles.bannerPad}>
          <StateBanner
            tone="error"
            message={sendError}
            actionLabel={failedMessage ? 'Retry' : undefined}
            onAction={failedMessage ? () => handleSend(failedMessage) : undefined}
          />
        </View>
      ) : null}

      {friendlyDataGaps.length > 0 ? (
        <View style={styles.bannerPad}>
          <StateBanner
            tone="warning"
            message={`Data gaps noted: ${friendlyDataGaps.join(', ')}.`}
          />
        </View>
      ) : null}

      {/* Message Stream */}
      <ScrollView
        ref={scrollRef}
        style={styles.stream}
        contentContainerStyle={{
          paddingTop: spacing.md,
          paddingHorizontal: spacing.screen,
          paddingBottom: tabBarHeight + insets.bottom + spacing.scrollBottom,
          gap: spacing.group,
          flexGrow: 1,
        }}
        onContentSizeChange={scrollToBottom}
        keyboardShouldPersistTaps="handled"
      >
        {loadingConvo ? (
          <View style={styles.centered}>
            <NemoMascot expression="thinking" size={56} />
            <ActivityIndicator size="small" color={colors.accent} style={styles.gapTop} />
            <Text style={[styles.muted, { color: colors.textSecondary }]}>
              Loading conversation…
            </Text>
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.centered}>
            <NemoMascot expression="curious" size={68} float={false} />
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              Ask Nemo about your finances
            </Text>
            <Text style={[styles.emptyCopy, { color: colors.textSecondary }]}>
              Nemo explains your actual and estimated figures from the backend and never modifies
              transactions or budgets.
            </Text>
          </View>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const ts = formatTimestamp(msg.created_at);
            return (
              <View
                key={msg.id || `${msg.role || 'm'}-${idx}`}
                style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowAssistant]}
              >
                {!isUser ? (
                  <NemoMascot expression="answering" size={28} animate={false} style={styles.msgAvatar} />
                ) : null}
                <View
                  style={[
                    styles.bubble,
                    {
                      borderRadius: radii.lg,
                      backgroundColor: isUser ? colors.accent : colors.surface,
                      borderColor: isUser ? colors.accent : colors.border,
                    },
                  ]}
                >
                  {isUser ? (
                    <Text style={[styles.bubbleText, { color: colors.onMint }]}>
                      {msg.content}
                    </Text>
                  ) : (
                    <AssistantMessage
                      content={msg.content}
                      color={colors.textPrimary}
                      spacing={spacing}
                    />
                  )}
                  {ts ? (
                    <Text
                      style={[
                        styles.timestamp,
                        { color: isUser ? colors.onMint : colors.textMuted },
                      ]}
                    >
                      {ts}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })
        )}

        {sending ? (
          <View style={[styles.bubbleRow, styles.bubbleRowAssistant]}>
            <NemoMascot expression="thinking" size={28} style={styles.msgAvatar} />
            <View
              style={[
                styles.bubble,
                { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg },
              ]}
            >
              <View style={styles.typingRow}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.muted, { color: colors.textSecondary }]}>Nemo is checking…</Text>
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {speech.error ? (
        <View style={styles.bannerPad}>
          <StateBanner tone="warning" message={speech.error} />
        </View>
      ) : null}
      {speech.isListening || speech.status === 'processing' ? (
        <View style={[styles.recordingIndicator, { backgroundColor: colors.accentSoft }]}>
          <View style={[styles.recordingDot, { backgroundColor: speech.isListening ? colors.danger : colors.accent }]} />
          <Text style={[styles.recordingText, { color: colors.textSecondary }]}>
            {speech.isListening ? 'Listening…' : 'Processing…'}
          </Text>
          {speech.isListening ? (
            <Pressable onPress={speech.stop} accessibilityRole="button">
              <Text style={[styles.recordingStop, { color: colors.accent }]}>Stop</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Composer */}
      <View
        style={[
          styles.composer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}
      >
        <TextInput
          value={draft}
          onChangeText={(text) => {
            setDraft(text);
            if (sendError) setSendError('');
          }}
          placeholder="Ask about your cash flow, budgets, or goals…"
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={MAX_MESSAGE_LENGTH}
          editable={!sending}
          style={[
            styles.input,
            {
              color: colors.textPrimary,
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderRadius: radii.md,
            },
          ]}
        />
        <Pressable
          onPress={handleMicrophonePress}
          disabled={sending || speech.status === 'processing'}
          style={[
            styles.uploadBtn,
            {
              padding: spacing.sm,
              backgroundColor: speech.isListening ? colors.dangerSoft : colors.accentSoft,
              borderColor: speech.isListening ? colors.danger : colors.border,
              borderRadius: radii.md,
              opacity: sending ? 0.55 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={speech.isListening ? 'Stop voice input' : 'Start voice input'}
        >
          <Feather
            name={speech.isListening ? 'mic-off' : 'mic'}
            size={18}
            color={speech.isListening ? colors.danger : colors.accent}
          />
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate('Money', { openStatements: true })}
          disabled={sending}
          style={[
            styles.uploadBtn,
            {
              padding: spacing.sm,
              backgroundColor: colors.accentSoft,
              borderColor: colors.border,
              borderRadius: radii.md,
              opacity: sending ? 0.55 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Import bank statement PDF"
        >
          <Feather name="paperclip" size={18} color={colors.accent} />
        </Pressable>
        <Pressable
          onPress={() => handleSend()}
          disabled={sending || !draft.trim()}
          style={[
            styles.sendBtn,
            {
              backgroundColor: colors.accent,
              borderRadius: radii.md,
              opacity: sending || !draft.trim() ? 0.55 : 1,
            },
          ]}
          accessibilityRole="button"
        >
          {sending ? (
            <ActivityIndicator size="small" color={colors.onMint} />
          ) : (
            <Text style={[styles.sendText, { color: colors.onMint }]}>Send</Text>
          )}
        </Pressable>
      </View>

      {/* Conversation History Modal */}
      <Modal
        visible={historyModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryModalVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Conversations</Text>
              <Pressable onPress={() => setHistoryModalVisible(false)}>
                <Text style={[styles.headerBtnText, { color: colors.accent }]}>Close</Text>
              </Pressable>
            </View>

            {historyError ? (
              <StateBanner
                tone="error"
                message={historyError}
                actionLabel="Retry"
                onAction={() => fetchConversations()}
              />
            ) : null}

            <ScrollView
              style={styles.historyList}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => fetchConversations({ isRefresh: true })}
                  tintColor={colors.accent}
                />
              }
            >
              {historyLoading ? (
                <ActivityIndicator size="small" color={colors.accent} style={styles.gapTop} />
              ) : conversations.length === 0 ? (
                <AppCard>
                  <Text style={[styles.muted, { color: colors.textSecondary }]}>
                    No past conversations yet. Start chatting with Nemo to save history.
                  </Text>
                </AppCard>
              ) : (
                conversations.map((c, idx) => {
                  const isActive = activeConversation && activeConversation.id === c.id;
                  return (
                    <View
                      key={c.id || `convo-${idx}`}
                      style={[
                        styles.convoRow,
                        {
                          borderColor: isActive ? colors.accent : colors.border,
                          backgroundColor: isActive ? colors.accentSoft : colors.background,
                          borderRadius: radii.md,
                        },
                      ]}
                    >
                      <Pressable disabled={sending} onPress={() => openConversation(c.id)} style={styles.convoInfo}>
                        <Text style={[styles.convoTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                          {c.title || 'Untitled conversation'}
                        </Text>
                        {c.updated_at ? (
                          <Text style={[styles.timestamp, { color: colors.textMuted }]}>
                            {formatTimestamp(c.updated_at)}
                          </Text>
                        ) : null}
                      </Pressable>
                      <Pressable
                        onPress={() => confirmDeleteConversation(c)}
                        style={styles.deleteBtn}
                      >
                        <Text style={[styles.deleteText, { color: colors.danger }]}>Delete</Text>
                      </Pressable>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, gap: 10 },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: '800' },
  subtitle: { fontSize: 11, marginTop: 1 },
  headerActions: { flexDirection: 'row', flexShrink: 0, gap: 6 },
  headerBtn: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  headerBtnText: { fontSize: 12, fontWeight: '700' },
  bannerPad: { paddingHorizontal: 14, paddingTop: 8 },
  recordingIndicator: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 7 },
  recordingDot: { width: 8, height: 8, borderRadius: 4 },
  recordingText: { flex: 1, fontSize: 12, fontWeight: '600' },
  recordingStop: { fontSize: 12, fontWeight: '800', paddingVertical: 4, paddingHorizontal: 6 },
  stream: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  gapTop: { marginTop: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '700', marginTop: 4 },
  emptyCopy: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  muted: { fontSize: 13 },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubbleRowUser: { justifyContent: 'flex-end' },
  bubbleRowAssistant: { justifyContent: 'flex-start' },
  msgAvatar: { marginBottom: 2 },
  bubble: { maxWidth: '82%', borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  assistantBold: { fontWeight: '700' },
  assistantBulletRow: { flexDirection: 'row' },
  assistantBulletContent: { flex: 1 },
  timestamp: { fontSize: 10, marginTop: 4, alignSelf: 'flex-end' },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    maxHeight: 110,
  },
  uploadBtn: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sendBtn: { paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 14, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: { borderWidth: 1, padding: 16, maxHeight: '72%', gap: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  historyList: { flexGrow: 0 },
  convoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  convoInfo: { flex: 1 },
  convoTitle: { fontSize: 14, fontWeight: '600' },
  deleteBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  deleteText: { fontSize: 12, fontWeight: '700' },
});
