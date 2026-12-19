const AppError = require('../utils/AppError');
const {
  validateCategoryForType,
  validateTransactionUpdateForSource,
} = require('../validators/phase3Validators');

const TRANSACTION_COLUMNS = [
  'id',
  'user_id',
  'statement_id',
  'statement_row_index',
  'type',
  'amount',
  'category',
  'description',
  'transaction_date',
  'source',
  'created_at',
  'updated_at',
].join(', ');

async function listTransactions(supabase, userId, filters = {}) {
  let query = supabase
    .from('transactions')
    .select(TRANSACTION_COLUMNS, { count: 'exact' })
    .eq('user_id', userId);

  if (filters.type) query = query.eq('type', filters.type);
  if (filters.category) query = query.eq('category', filters.category);
  if (filters.source) query = query.eq('source', filters.source);
  if (filters.startDate) query = query.gte('transaction_date', filters.startDate);
  if (filters.endDate) query = query.lte('transaction_date', filters.endDate);

  const limit = filters.limit || 50;
  const offset = filters.offset || 0;

  // Deterministic ordering with id tie-breaker for stable pagination
  query = query
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + limit - 1);

  const { data, error, count } = await query;
  if (error) {
    throw new AppError('Failed to fetch transactions', 500, 'TRANSACTION_FETCH_ERROR');
  }

  return {
    items: data || [],
    pagination: {
      total: typeof count === 'number' ? count : (data ? data.length : 0),
      limit,
      offset,
    },
  };
}

async function getTransactionById(supabase, userId, transactionId) {
  const { data, error } = await supabase
    .from('transactions')
    .select(TRANSACTION_COLUMNS)
    .eq('id', transactionId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to fetch transaction', 500, 'TRANSACTION_FETCH_ERROR');
  }
  if (!data) {
    throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
  }
  return data;
}

/**
 * Inserts a manual transaction strictly respecting column-level grants in 001_initial_schema.sql.
 * Never passes source, statement_id, or statement_row_index (DB defaults source = 'manual').
 */
async function createTransaction(supabase, userId, payload) {
  const insertRow = {
    user_id: userId,
    type: payload.type,
    amount: payload.amount,
    category: payload.category,
    description: payload.description,
  };
  if (payload.transaction_date) {
    insertRow.transaction_date = payload.transaction_date;
  }

  const { data, error } = await supabase
    .from('transactions')
    .insert(insertRow)
    .select(TRANSACTION_COLUMNS)
    .single();

  if (error) {
    if (error.code === '23514') {
      throw new AppError('Transaction violates category or amount constraints', 400, 'TRANSACTION_CONSTRAINT_ERROR');
    }
    throw new AppError('Failed to create transaction', 500, 'TRANSACTION_CREATE_ERROR');
  }
  return data;
}

/**
 * Updates allowed columns strictly respecting:
 * 1. Column-level UPDATE grants in 001_initial_schema.sql (source, statement_id, statement_row_index never written).
 * 2. Source-based editing policy:
 *    - manual: type, amount, category, description, transaction_date
 *    - bank_statement: category and description ONLY (type, amount, transaction_date are immutable).
 * 3. Combined (type, category) consistency against the existing record.
 */
async function updateTransaction(supabase, userId, transactionId, updates) {
  const existing = await getTransactionById(supabase, userId, transactionId);

  validateTransactionUpdateForSource(existing.source, updates);

  const effectiveType = existing.source === 'bank_statement'
    ? existing.type
    : (updates.type ?? existing.type);
  const effectiveCategory = updates.category ?? existing.category;
  validateCategoryForType(effectiveType, effectiveCategory);

  const allowedUpdates = {};
  if (existing.source === 'bank_statement') {
    if (updates.category !== undefined) allowedUpdates.category = updates.category;
    if (updates.description !== undefined) allowedUpdates.description = updates.description;
  } else {
    if (updates.type !== undefined) allowedUpdates.type = updates.type;
    if (updates.amount !== undefined) allowedUpdates.amount = updates.amount;
    if (updates.category !== undefined) allowedUpdates.category = updates.category;
    if (updates.description !== undefined) allowedUpdates.description = updates.description;
    if (updates.transaction_date !== undefined) allowedUpdates.transaction_date = updates.transaction_date;
  }

  const { data, error } = await supabase
    .from('transactions')
    .update(allowedUpdates)
    .eq('id', transactionId)
    .eq('user_id', userId)
    .select(TRANSACTION_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === '23514') {
      throw new AppError('Transaction violates category or amount constraints', 400, 'TRANSACTION_CONSTRAINT_ERROR');
    }
    throw new AppError('Failed to update transaction', 500, 'TRANSACTION_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
  }
  return data;
}

async function deleteTransaction(supabase, userId, transactionId) {
  const { data, error } = await supabase
    .from('transactions')
    .delete()
    .eq('id', transactionId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to delete transaction', 500, 'TRANSACTION_DELETE_ERROR');
  }
  if (!data) {
    throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
  }
  return { deleted: true, id: data.id };
}


const KEYSET_PAGE_SIZE = 500;
const MAX_AGGREGATION_ROWS = 50000;

/**
 * Fetches all transactions in [startDate, endDate] for a user using deterministic
 * keyset/cursor pagination ordered by (transaction_date ASC, created_at ASC, id ASC).
 *
 * Concurrency limitation: PostgREST executes each chunk as an independent HTTP request
 * without a shared REPEATABLE READ transaction snapshot. Concurrent writes ahead of the
 * cursor during a multi-chunk fetch can still affect the combined result.
 */
async function listTransactionsInDateRange(supabase, userId, startDate, endDate, {
  pageSize = KEYSET_PAGE_SIZE,
  maxRows = MAX_AGGREGATION_ROWS,
} = {}) {
  const allRows = [];
  let cursor = null;

  while (true) {
    let query = supabase
      .from('transactions')
      .select(TRANSACTION_COLUMNS)
      .eq('user_id', userId)
      .gte('transaction_date', startDate)
      .lte('transaction_date', endDate);

    if (cursor) {
      const { transaction_date: d, created_at: c, id } = cursor;
      query = query.or(
        `transaction_date.gt.${d},and(transaction_date.eq.${d},created_at.gt.${c}),and(transaction_date.eq.${d},created_at.eq.${c},id.gt.${id})`
      );
    }

    query = query
      .order('transaction_date', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(pageSize);

    const { data, error } = await query;
    if (error) {
      throw new AppError('Failed to fetch transactions for aggregation', 500, 'TRANSACTION_FETCH_ERROR');
    }

    const batch = data || [];
    if (batch.length === 0) break;

    if (allRows.length + batch.length > maxRows) {
      throw new AppError(
        'Transaction volume exceeds safe aggregation limit',
        413,
        'AGGREGATION_LIMIT_EXCEEDED'
      );
    }

    allRows.push(...batch);
    if (batch.length < pageSize) break;

    const last = batch[batch.length - 1];
    cursor = {
      transaction_date: last.transaction_date,
      created_at: last.created_at,
      id: last.id,
    };
  }

  return allRows;
}

module.exports = {
  TRANSACTION_COLUMNS,
  listTransactions,
  listTransactionsInDateRange,
  KEYSET_PAGE_SIZE,
  MAX_AGGREGATION_ROWS,
  getTransactionById,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
