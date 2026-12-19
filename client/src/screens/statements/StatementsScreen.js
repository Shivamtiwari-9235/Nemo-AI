import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import {
  listStatements,
  uploadStatementPdf,
  getStatementPreview,
  reviewStatementRows,
  confirmStatement,
  discardStatement,
} from '../../api/statementsApi';
import { useTheme } from '../../theme/ThemeContext';
import { formatDate } from '../../utils/formatters';
import NemoMascot from '../../components/nemo/NemoMascot';
import AppCard from '../../components/ui/AppCard';
import StateBanner from '../../components/ui/StateBanner';
import DraftRowEditor from '../../components/statements/DraftRowEditor';

const STATUS_FILTERS = ['', 'parsed', 'processing', 'confirmed', 'failed', 'discarded'];
const ALLOWED_TYPES = ['income', 'expense'];
const ALLOWED_CATEGORIES = [
  'housing',
  'groceries',
  'transportation',
  'utilities',
  'shopping',
  'entertainment',
  'subscriptions',
  'healthcare',
  'salary',
  'business',
  'freelance',
  'investments',
  'allowance',
  'other',
];

function normalizeListResponse(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

function extractDraftRowsArray(payload) {
  if (!payload || typeof payload !== 'object') {
    return { present: false, rows: null };
  }
  if (Array.isArray(payload.draft_transactions)) {
    return { present: true, rows: payload.draft_transactions };
  }
  if (payload.statement && Array.isArray(payload.statement.draft_transactions)) {
    return { present: true, rows: payload.statement.draft_transactions };
  }
  return { present: false, rows: null };
}

function getDraftRowsFromPreview(preview) {
  const res = extractDraftRowsArray(preview);
  return res.present ? res.rows : [];
}

function getStatementFromPreview(preview) {
  if (!preview || typeof preview !== 'object') return null;
  if (preview.statement && typeof preview.statement === 'object') return preview.statement;
  return preview;
}

function attachRowKeys(rows, statementId) {
  return rows.map((row, idx) => {
    const hasIdx = row && row.row_index !== undefined && row.row_index !== null;
    const stableKey = hasIdx
      ? `${statementId || 'stmt'}-idx-${row.row_index}`
      : `${statementId || 'stmt'}-pos-${idx}`;
    return { ...row, _rowKey: stableKey };
  });
}

function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const m = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(dateStr.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function validateDraftRowsForConfirm(rows) {
  const included = rows.filter((r) => !r || !r.excluded);
  if (included.length === 0) {
    return 'At least one non-excluded draft row is required before confirmation.';
  }
  for (let i = 0; i < included.length; i += 1) {
    const r = included[i];
    const label =
      r && r.row_index !== undefined && r.row_index !== null
        ? `Draft #${r.row_index}`
        : `Draft row ${i + 1}`;
    if (!r || !ALLOWED_TYPES.includes(r.type)) {
      return `${label}: select a valid type (income or expense).`;
    }
    if (!r.category || !ALLOWED_CATEGORIES.includes(r.category)) {
      return `${label}: select a valid category.`;
    }
    const amtStr = r.amount === undefined || r.amount === null ? '' : String(r.amount).trim();
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amtStr) || Number(amtStr) <= 0) {
      return `${label}: enter a valid positive amount.`;
    }
    if (!isValidCalendarDate(r.transaction_date)) {
      return `${label}: enter a valid date in YYYY-MM-DD format.`;
    }
  }
  return null;
}

export default function StatementsScreen({ onBack, onConfirmed }) {
  const { colors, radii, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [statements, setStatements] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);

  // Review / Preview Modal state
  const [reviewVisible, setReviewVisible] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewStatement, setReviewStatement] = useState(null);
  const [draftRows, setDraftRows] = useState([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null);
  const [discardingId, setDiscardingId] = useState(null);

  const fetchStatements = useCallback(async (nextFilter = statusFilter, { isRefresh = false } = {}) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const filters = {};
      if (nextFilter) filters.status = nextFilter;
      const data = await listStatements(filters);
      const nextStatements = normalizeListResponse(data);
      setStatements(
        nextFilter
          ? nextStatements
          : nextStatements.filter((statement) => statement.status !== 'discarded')
      );
    } catch (err) {
      setError(err && err.message ? err.message : 'Unable to load bank statements.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchStatements(statusFilter);
  }, [fetchStatements, statusFilter]);

  const handlePickPdf = async () => {
    setError('');
    setNotice('');
    try {
      const DocumentPicker = require('expo-document-picker');
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (res && !res.canceled && Array.isArray(res.assets) && res.assets.length > 0) {
        const asset = res.assets[0];
        setSelectedFile({
          uri: asset.uri,
          name: asset.name || 'statement.pdf',
          mimeType: asset.mimeType || 'application/pdf',
        });
      }
    } catch (err) {
      setError(err && err.message ? err.message : 'Unable to open the PDF picker. Please try again.');
    }
  };

  const handleUpload = async () => {
    if (uploading) return;
    if (!selectedFile || !selectedFile.uri) {
      setError('Select a PDF bank statement before uploading.');
      return;
    }

    setUploading(true);
    setError('');
    setNotice('');
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: selectedFile.uri,
        name: selectedFile.name,
        type: selectedFile.mimeType || 'application/pdf',
      });

      const created = await uploadStatementPdf(formData);
      setSelectedFile(null);
      setNotice('Statement uploaded. Inspect and review extracted drafts before confirming.');
      await fetchStatements(statusFilter, { isRefresh: true });

      const createdId = created && (created.id || (created.statement && created.statement.id));
      if (createdId) {
        await openPreviewModal(createdId);
      }
    } catch (err) {
      setError(err && err.message ? err.message : 'Unable to upload statement PDF.');
    } finally {
      setUploading(false);
    }
  };

  const openPreviewModal = async (statementId) => {
    if (!statementId) return;
    setReviewVisible(true);
    setReviewLoading(true);
    setReviewError('');
    setReviewStatement(null);
    setDraftRows([]);
    setHasUnsavedChanges(false);
    try {
      const preview = await getStatementPreview(statementId);
      const stmt = getStatementFromPreview(preview);
      const extracted = extractDraftRowsArray(preview);
      setReviewStatement(stmt);
      setDraftRows(
        extracted.present
          ? attachRowKeys(extracted.rows, stmt && stmt.id ? stmt.id : statementId)
          : []
      );
      setHasUnsavedChanges(false);
    } catch (err) {
      setReviewError(err && err.message ? err.message : 'Unable to load statement preview.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleRowPatch = (rowKey, patch) => {
    setDraftRows((prev) =>
      prev.map((row) => (row && row._rowKey === rowKey ? { ...row, ...patch } : row))
    );
    setHasUnsavedChanges(true);
    setReviewError('');
  };

  const handleSaveReview = async () => {
    if (!reviewStatement || !reviewStatement.id || savingReview) return;

    const missingIndexRows = draftRows.filter(
      (row) => !row || row.row_index === undefined || row.row_index === null
    );
    if (missingIndexRows.length > 0) {
      setReviewError(
        'Cannot save review: one or more draft rows are missing row_index required by the review contract.'
      );
      return;
    }

    setSavingReview(true);
    setReviewError('');
    try {
      const payloadRows = draftRows.map((row) => ({
        row_index: row.row_index,
        description: row.description,
        transaction_date: row.transaction_date,
        type: row.type,
        amount: row.amount,
        category: row.category,
        excluded: Boolean(row.excluded),
      }));
      const updated = await reviewStatementRows(reviewStatement.id, payloadRows);
      const nextStmt = getStatementFromPreview(updated);
      if (nextStmt) setReviewStatement(nextStmt);
      // Distinguish explicit [] (clear drafts) from absent/non-array (preserve local drafts)
      const extracted = extractDraftRowsArray(updated);
      if (extracted.present) {
        setDraftRows(attachRowKeys(extracted.rows, reviewStatement.id));
      }
      setHasUnsavedChanges(false);
      setNotice('Review saved. You can now confirm import if all rows are valid.');
      await fetchStatements(statusFilter, { isRefresh: true });
    } catch (err) {
      setReviewError(err && err.message ? err.message : 'Unable to save draft review changes.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleConfirmFromReview = () => {
    if (!reviewStatement || !reviewStatement.id || confirmingId) return;
    if (reviewStatement.status !== 'parsed') {
      setReviewError('Only parsed statements can be confirmed.');
      return;
    }
    if (hasUnsavedChanges) {
      setReviewError('Save your review changes before confirming import.');
      return;
    }
    const validationErr = validateDraftRowsForConfirm(draftRows);
    if (validationErr) {
      setReviewError(validationErr);
      return;
    }

    const statementId = reviewStatement.id;
    Alert.alert(
      'Confirm statement import?',
      'Only reviewed non-excluded draft rows will be imported into your ledger.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Import',
          onPress: async () => {
            if (confirmingId) return;
            setConfirmingId(statementId);
            setReviewError('');
            setError('');
            try {
              await confirmStatement(statementId);
              setReviewVisible(false);
              setHasUnsavedChanges(false);
              setNotice('Statement confirmed and transactions imported.');
              await fetchStatements(statusFilter, { isRefresh: true });
              if (typeof onConfirmed === 'function') {
                onConfirmed();
              }
            } catch (err) {
              setReviewError(err && err.message ? err.message : 'Unable to confirm statement.');
            } finally {
              setConfirmingId(null);
            }
          },
        },
      ]
    );
  };

  const handleDiscard = (statement) => {
    if (!statement || !statement.id || discardingId) return;
    if (statement.status === 'confirmed') return;

    Alert.alert(
      'Discard statement?',
      `Discard "${statement.file_name || 'this statement'}"? Confirmed statements cannot be discarded.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            if (discardingId) return;
            setDiscardingId(statement.id);
            setError('');
            try {
              await discardStatement(statement.id);
              setStatements((current) => current.filter((item) => item.id !== statement.id));
              if (reviewStatement && reviewStatement.id === statement.id) {
                setReviewVisible(false);
              }
              setNotice('Statement discarded.');
              await fetchStatements(statusFilter, { isRefresh: true });
            } catch (err) {
              setError(err && err.message ? err.message : 'Unable to discard statement.');
            } finally {
              setDiscardingId(null);
            }
          },
        },
      ]
    );
  };

  const reviewStatus = reviewStatement && reviewStatement.status;
  const isProcessingPreview = reviewStatus === 'processing';
  const isFailedPreview = reviewStatus === 'failed';
  const isEditableDraftStatus = reviewStatus === 'parsed';
  const canConfirm =
    isEditableDraftStatus &&
    !hasUnsavedChanges &&
    !savingReview &&
    !confirmingId &&
    validateDraftRowsForConfirm(draftRows) === null;
  const mascotExpression = loading || error
    ? 'thinking'
    : statements.length === 0
      ? 'curious'
      : 'neutral';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: spacing.screen,
          paddingHorizontal: spacing.screen,
          paddingBottom: tabBarHeight + insets.bottom + spacing.scrollBottom,
          gap: spacing.section,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchStatements(statusFilter, { isRefresh: true })}
            tintColor={colors.accent}
          />
        }
      >
        {/* Top bar */}
        <View style={[styles.headerRow, { gap: spacing.sm }]}>
          <View style={[styles.headerBrand, { gap: spacing.sm }]}>
            <NemoMascot expression={mascotExpression} size="sm" float={false} />
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
                Statements
              </Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                Mandatory draft review before confirmation
              </Text>
            </View>
          </View>
          {typeof onBack === 'function' ? (
            <Pressable
              onPress={onBack}
              style={[
                styles.backBtn,
                {
                  paddingHorizontal: spacing.sm,
                  paddingVertical: spacing.xs,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text
                style={[styles.backBtnText, { color: colors.textPrimary }]}
                numberOfLines={1}
              >
                Back to Money
              </Text>
            </Pressable>
          ) : null}
        </View>

        {error ? (
          <StateBanner
            tone="error"
            message={error}
            actionLabel="Retry"
            onAction={() => fetchStatements(statusFilter)}
          />
        ) : null}
        {notice ? <StateBanner tone="success" message={notice} /> : null}

        <AppCard style={styles.uploadCard}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Upload PDF Statement</Text>
          <Text style={[styles.uploadHint, { color: colors.textMuted }]}>
            Select a PDF bank statement to extract draft transactions for review.
          </Text>
          <View style={styles.uploadRow}>
            <Pressable
              disabled={uploading}
              onPress={handlePickPdf}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, borderRadius: radii.md },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                {selectedFile ? selectedFile.name : 'Choose PDF'}
              </Text>
            </Pressable>
            <Pressable
              disabled={uploading || !selectedFile}
              onPress={handleUpload}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: colors.accent,
                  borderRadius: radii.md,
                  opacity: uploading || !selectedFile ? 0.55 : 1,
                },
              ]}
            >
              {uploading ? (
                <ActivityIndicator size="small" color={colors.onMint} />
              ) : (
                <Text style={[styles.primaryBtnText, { color: colors.onMint }]}>Upload</Text>
              )}
            </Pressable>
          </View>
        </AppCard>

        {/* Status filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <Pressable
                key={st || 'all'}
                onPress={() => setStatusFilter(st)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text style={[styles.filterText, { color: active ? colors.onMint : colors.textSecondary }]}>
                  {st || 'all'}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Uploaded statement history (no direct Confirm action; Review Drafts required) */}
        {loading ? (
          <View style={styles.centered}>
            <NemoMascot expression="thinking" size={56} />
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.muted, { color: colors.textSecondary }]}>Loading statements…</Text>
          </View>
        ) : statements.length === 0 ? (
          <AppCard>
            <NemoMascot expression="curious" size={64} float />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>No statements yet</Text>
            <Text style={[styles.muted, { color: colors.textSecondary }]}>
              Upload a bank statement PDF to see your drafts here.
            </Text>
          </AppCard>
        ) : (
          statements.map((stmt, idx) => {
            const isConfirmed = stmt.status === 'confirmed';
            const isBusy = confirmingId === stmt.id || discardingId === stmt.id;
            return (
              <AppCard key={stmt.id || `stmt-${idx}`} style={styles.stmtCard}>
                <View style={styles.stmtTop}>
                  <View style={styles.stmtInfo}>
                    <Text style={[styles.stmtName, { color: colors.textPrimary }]} numberOfLines={1}>
                      {stmt.file_name || 'Statement PDF'}
                    </Text>
                    <Text style={[styles.stmtMeta, { color: colors.textMuted }]}>
                      Status: {stmt.status || 'unknown'}
                      {stmt.created_at ? ` · ${formatDate(stmt.created_at)}` : ''}
                    </Text>
                    {stmt.error_message ? (
                      <Text style={[styles.stmtError, { color: colors.danger }]}>
                        {stmt.error_message}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.stmtActions}>
                  {stmt.status === 'parsed' || isConfirmed ? (
                    <Pressable
                      disabled={isBusy}
                      onPress={() => openPreviewModal(stmt.id)}
                      style={[
                        styles.smallBtn,
                        { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md },
                      ]}
                    >
                      <Text style={[styles.smallBtnText, { color: colors.textPrimary }]}>
                        {isConfirmed ? 'View Drafts' : 'Review Drafts'}
                      </Text>
                    </Pressable>
                  ) : null}

                  {stmt.status === 'parsed' ? (
                    <Pressable
                      disabled={isBusy}
                      onPress={() => handleDiscard(stmt)}
                      style={[
                        styles.smallBtn,
                        { backgroundColor: colors.dangerSoft, borderRadius: radii.md },
                      ]}
                    >
                      <Text style={[styles.smallBtnText, { color: colors.danger }]}>
                        {discardingId === stmt.id ? 'Discarding…' : 'Discard'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </AppCard>
            );
          })
        )}
      </ScrollView>

      {/* Draft Review & Confirmation Modal */}
      <Modal
        visible={reviewVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setReviewVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.background, borderColor: colors.border, borderRadius: radii.lg },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleCol}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  {reviewStatement && reviewStatement.file_name
                    ? reviewStatement.file_name
                    : 'Draft Statement Review'}
                </Text>
                <Text style={[styles.stmtMeta, { color: colors.textMuted }]}>
                  Draft rows only · Status: {reviewStatus || 'loading'}
                </Text>
              </View>
              <Pressable onPress={() => setReviewVisible(false)}>
                <Text style={[styles.backBtnText, { color: colors.accent }]}>Close</Text>
              </Pressable>
            </View>

            {reviewError ? <StateBanner tone="error" message={reviewError} /> : null}
            {hasUnsavedChanges ? (
              <StateBanner
                tone="warning"
                message="You have unsaved review changes. Save review before confirming import."
              />
            ) : null}

            <ScrollView style={styles.modalScroll} contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
              {reviewLoading ? (
                <ActivityIndicator size="small" color={colors.accent} style={styles.centered} />
              ) : isProcessingPreview ? (
                <AppCard style={styles.centered}>
                  <ActivityIndicator size="small" color={colors.accent} />
                  <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                    Extraction still processing
                  </Text>
                  <Text style={[styles.muted, { color: colors.textSecondary }]}>
                    Draft rows are not ready yet. Refresh preview to check status.
                  </Text>
                  <Pressable
                    onPress={() => reviewStatement && openPreviewModal(reviewStatement.id)}
                    style={[styles.smallBtn, { backgroundColor: colors.accentSoft, borderRadius: radii.md }]}
                  >
                    <Text style={[styles.smallBtnText, { color: colors.accent }]}>Refresh Preview</Text>
                  </Pressable>
                </AppCard>
              ) : isFailedPreview ? (
                <AppCard style={styles.centered}>
                  <Text style={[styles.sectionTitle, { color: colors.danger }]}>
                    Extraction failed
                  </Text>
                  <Text style={[styles.muted, { color: colors.textSecondary }]}>
                    {(reviewStatement && reviewStatement.error_message) ||
                      'Statement extraction did not complete. Discard or re-upload.'}
                  </Text>
                </AppCard>
              ) : draftRows.length === 0 ? (
                <AppCard>
                  <Text style={[styles.muted, { color: colors.textSecondary }]}>
                    No draft rows returned for this statement.
                  </Text>
                </AppCard>
              ) : (
                draftRows.map((row, idx) => (
                  <DraftRowEditor
                    key={row._rowKey || `row-${idx}`}
                    rowKey={row._rowKey}
                    row={row}
                    editable={Boolean(isEditableDraftStatus)}
                    onChangeRow={handleRowPatch}
                  />
                ))
              )}
            </ScrollView>

            {isEditableDraftStatus ? (
              <View style={styles.modalFooter}>
                <Pressable
                  disabled={!hasUnsavedChanges || savingReview || Boolean(confirmingId)}
                  onPress={handleSaveReview}
                  style={[
                    styles.secondaryBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                      flex: 1,
                      opacity: !hasUnsavedChanges || savingReview || confirmingId ? 0.55 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                    {savingReview ? 'Saving…' : 'Save Review'}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={!canConfirm}
                  onPress={handleConfirmFromReview}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: colors.accent,
                      borderRadius: radii.md,
                      flex: 1,
                      opacity: canConfirm ? 1 : 0.5,
                    },
                  ]}
                >
                  <Text style={[styles.primaryBtnText, { color: colors.onMint }]}>
                    {confirmingId === reviewStatement.id ? 'Confirming…' : 'Confirm Import'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 },
  headerBrand: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  backBtn: { flexShrink: 0, borderWidth: 1 },
  backBtnText: { fontSize: 12, fontWeight: '700' },
  uploadCard: { gap: 10 },
  uploadHint: { fontSize: 11 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  uploadRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  secondaryBtn: { flex: 1, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' },
  secondaryBtnText: { fontSize: 13, fontWeight: '600' },
  primaryBtn: { paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { fontSize: 13, fontWeight: '700' },
  filterRow: { gap: 8 },
  filterChip: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  filterText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  centered: { paddingVertical: 28, alignItems: 'center', gap: 8 },
  muted: { fontSize: 13, textAlign: 'center' },
  stmtCard: { gap: 10 },
  stmtTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  stmtInfo: { flex: 1, gap: 2 },
  stmtName: { fontSize: 14, fontWeight: '700' },
  stmtMeta: { fontSize: 11 },
  stmtError: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  stmtActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 7 },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: { borderWidth: 1, padding: 14, maxHeight: '88%', gap: 10 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  modalTitleCol: { flex: 1 },
  modalScroll: { flexGrow: 0 },
  modalFooter: { flexDirection: 'row', gap: 8, paddingTop: 4 },
});
