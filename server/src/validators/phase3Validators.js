const AppError = require('../utils/AppError');
const {
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  BUDGET_CATEGORIES,
  TRANSACTION_TYPES,
  TRANSACTION_SOURCES,
  SAVINGS_GOAL_STATUSES,
} = require('../config/constants');
const { isNonEmptyString } = require('./requestValidators');

const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH_YEAR_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_NUMERIC_12_2 = 9999999999.99;

const BANK_STATEMENT_EDITABLE_FIELDS = ['category', 'description'];
const BANK_STATEMENT_IMMUTABLE_FIELDS = ['type', 'amount', 'transaction_date'];

function assertPlainObject(body, label = 'Request body') {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(`${label} must be a valid JSON object`, 400, 'INVALID_BODY');
  }
}

const DECIMAL_2_REGEX = /^\d{1,10}(\.\d{1,2})?$/;

/**
 * Validates decimal precision strictly without floating-point epsilon comparisons.
 * Accepts finite JS numbers (or canonical numeric strings if passed directly)
 * with at most 2 fractional digits and no scientific notation.
 */
function hasAtMostTwoDecimals(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!DECIMAL_2_REGEX.test(trimmed)) {
      return false;
    }
    return true;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return false;
  }
  // String(value) in JS preserves exact significant digits for numbers in [1e-6, 1e21].
  // Reject scientific notation (e.g., 1e-9) and any string with more than 2 fractional digits.
  const str = String(value);
  return DECIMAL_2_REGEX.test(str);
}

function normalizeDecimalInput(value, fieldName) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!DECIMAL_2_REGEX.test(trimmed)) {
      throw new AppError(
        `${fieldName} must be a valid non-negative decimal with at most 2 decimal places`,
        400,
        'VALIDATION_ERROR',
        { field: fieldName }
      );
    }
    return Number(trimmed);
  }
  return value;
}

function parsePositiveNumber(value, fieldName) {
  const num = normalizeDecimalInput(value, fieldName);
  if (typeof num !== 'number' || !Number.isFinite(num) || num <= 0) {
    throw new AppError(`${fieldName} must be a finite number greater than 0`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  if (num > MAX_NUMERIC_12_2) {
    throw new AppError(`${fieldName} exceeds maximum supported value`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  if (!hasAtMostTwoDecimals(typeof value === 'string' ? value : num)) {
    throw new AppError(`${fieldName} can have at most 2 decimal places`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  const rounded = Math.round(num * 100) / 100;
  if (rounded <= 0) {
    throw new AppError(`${fieldName} must be greater than 0`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  return rounded;
}

function parseNonNegativeNumber(value, fieldName) {
  const num = normalizeDecimalInput(value, fieldName);
  if (typeof num !== 'number' || !Number.isFinite(num) || num < 0) {
    throw new AppError(`${fieldName} must be a finite number greater than or equal to 0`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  if (num > MAX_NUMERIC_12_2) {
    throw new AppError(`${fieldName} exceeds maximum supported value`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  if (!hasAtMostTwoDecimals(typeof value === 'string' ? value : num)) {
    throw new AppError(`${fieldName} can have at most 2 decimal places`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  return Math.round(num * 100) / 100;
}

function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function validateCategoryForType(type, category) {
  const allowed = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  if (!allowed.includes(category)) {
    throw new AppError(
      `Invalid category "${category}" for transaction type "${type}". Allowed: ${allowed.join(', ')}`,
      400,
      'VALIDATION_ERROR',
      { field: 'category' }
    );
  }
}

/**
 * Enforces source-specific editing rules for transactions:
 * - manual: type, amount, category, description, transaction_date
 * - bank_statement: ONLY category and description
 */
function validateTransactionUpdateForSource(source, updates) {
  if (!TRANSACTION_SOURCES.includes(source)) {
    throw new AppError(`Unsupported transaction source: ${source}`, 400, 'VALIDATION_ERROR');
  }
  if (source === 'bank_statement') {
    const blockedFields = BANK_STATEMENT_IMMUTABLE_FIELDS.filter(
      (field) => updates[field] !== undefined
    );
    if (blockedFields.length > 0) {
      throw new AppError(
        `Bank statement transactions only allow editing category and description. Immutable fields supplied: ${blockedFields.join(', ')}`,
        403,
        'FORBIDDEN_STATEMENT_TRANSACTION_FIELD',
        { immutableFields: blockedFields, editableFields: BANK_STATEMENT_EDITABLE_FIELDS }
      );
    }
  }
}

/**
 * Ensures savings goal status is always consistent with current_amount and target_amount.
 * Rejects explicitly supplied statuses that contradict the amounts.
 */
function resolveSavingsGoalStatus(currentAmount, targetAmount, explicitStatus) {
  const derivedStatus = currentAmount >= targetAmount ? 'completed' : 'active';
  if (explicitStatus === undefined) {
    return derivedStatus;
  }
  if (!SAVINGS_GOAL_STATUSES.includes(explicitStatus)) {
    throw new AppError(
      `status must be one of: ${SAVINGS_GOAL_STATUSES.join(', ')}`,
      400,
      'VALIDATION_ERROR',
      { field: 'status' }
    );
  }
  if (explicitStatus !== derivedStatus) {
    const reason = explicitStatus === 'completed'
      ? 'cannot mark goal as completed while current_amount is less than target_amount'
      : 'cannot mark goal as active when current_amount has reached or exceeded target_amount';
    throw new AppError(
      `Invalid savings goal status "${explicitStatus}": ${reason}`,
      400,
      'INVALID_GOAL_STATUS_TRANSITION',
      { field: 'status', expectedStatus: derivedStatus }
    );
  }
  return explicitStatus;
}

function getMonthDateRange(monthYear) {
  const [year, month] = monthYear.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const paddedMonth = String(month).padStart(2, '0');
  return {
    startDate: `${year}-${paddedMonth}-01`,
    endDate: `${year}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`,
  };
}

function parseStrictIntParam(rawValue, fieldName, { min, max = Number.MAX_SAFE_INTEGER }) {
  if (typeof rawValue === 'number' && Number.isInteger(rawValue)) {
    if (rawValue < min || rawValue > max) {
      throw new AppError(`${fieldName} must be an integer between ${min} and ${max}`, 400, 'VALIDATION_ERROR', {
        field: fieldName,
      });
    }
    return rawValue;
  }
  if (typeof rawValue !== 'string' || !/^\d+$/.test(rawValue.trim())) {
    throw new AppError(`${fieldName} must be a valid non-negative integer`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  const parsed = Number.parseInt(rawValue.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new AppError(`${fieldName} must be an integer between ${min} and ${max}`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  return parsed;
}

// ============================================================================
// TRANSACTIONS VALIDATORS
// ============================================================================
function validateTransactionFilters(query = {}) {
  const filters = {};

  if (query.type !== undefined && query.type !== '') {
    if (!TRANSACTION_TYPES.includes(query.type)) {
      throw new AppError(`type must be one of: ${TRANSACTION_TYPES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'type',
      });
    }
    filters.type = query.type;
  }

  if (query.category !== undefined && query.category !== '') {
    const allCategories = Array.from(new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]));
    if (!allCategories.includes(query.category)) {
      throw new AppError(`Unsupported category filter: ${query.category}`, 400, 'VALIDATION_ERROR', {
        field: 'category',
      });
    }
    filters.category = query.category;
  }

  if (query.source !== undefined && query.source !== '') {
    if (!TRANSACTION_SOURCES.includes(query.source)) {
      throw new AppError(`source must be one of: ${TRANSACTION_SOURCES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'source',
      });
    }
    filters.source = query.source;
  }

  if (query.month_year !== undefined && query.month_year !== '') {
    if (typeof query.month_year !== 'string' || !MONTH_YEAR_REGEX.test(query.month_year)) {
      throw new AppError('month_year must be in YYYY-MM format', 400, 'VALIDATION_ERROR', {
        field: 'month_year',
      });
    }
    const { startDate, endDate } = getMonthDateRange(query.month_year);
    filters.startDate = startDate;
    filters.endDate = endDate;
  }

  if (query.start_date !== undefined && query.start_date !== '') {
    if (!isValidCalendarDate(query.start_date)) {
      throw new AppError('start_date must be a valid YYYY-MM-DD date', 400, 'VALIDATION_ERROR', {
        field: 'start_date',
      });
    }
    filters.startDate = query.start_date;
  }

  if (query.end_date !== undefined && query.end_date !== '') {
    if (!isValidCalendarDate(query.end_date)) {
      throw new AppError('end_date must be a valid YYYY-MM-DD date', 400, 'VALIDATION_ERROR', {
        field: 'end_date',
      });
    }
    filters.endDate = query.end_date;
  }

  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    throw new AppError('start_date cannot be after end_date', 400, 'VALIDATION_ERROR', {
      field: 'start_date',
    });
  }

  filters.limit = query.limit !== undefined && query.limit !== ''
    ? parseStrictIntParam(query.limit, 'limit', { min: 1, max: 200 })
    : 50;

  filters.offset = query.offset !== undefined && query.offset !== ''
    ? parseStrictIntParam(query.offset, 'offset', { min: 0 })
    : 0;

  return filters;
}

function validateTransactionCreate(body) {
  assertPlainObject(body);

  // Prevent clients from attempting to bypass bank-statement review or insert estimates as actuals
  if (body.source !== undefined && body.source !== 'manual') {
    throw new AppError(
      'Direct transaction creation only supports manual entries; bank_statement transactions require statement confirmation',
      403,
      'FORBIDDEN_TRANSACTION_SOURCE'
    );
  }
  if (body.is_estimate === true) {
    throw new AppError(
      'Onboarding estimates cannot be inserted as actual transactions; use /api/expenses/estimates instead',
      400,
      'ESTIMATE_NOT_ALLOWED_AS_TRANSACTION'
    );
  }
  if (body.statement_id !== undefined || body.statement_row_index !== undefined) {
    throw new AppError(
      'statement_id and statement_row_index cannot be supplied on manual transactions',
      403,
      'FORBIDDEN_PROVENANCE_FIELDS'
    );
  }

  if (!TRANSACTION_TYPES.includes(body.type)) {
    throw new AppError(`type must be one of: ${TRANSACTION_TYPES.join(', ')}`, 400, 'VALIDATION_ERROR', {
      field: 'type',
    });
  }
  const amount = parsePositiveNumber(body.amount, 'amount');
  validateCategoryForType(body.type, body.category);

  let description = '';
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      throw new AppError('description must be a string', 400, 'VALIDATION_ERROR', { field: 'description' });
    }
    description = body.description.trim();
  }

  let transactionDate;
  if (body.transaction_date !== undefined) {
    if (!isValidCalendarDate(body.transaction_date)) {
      throw new AppError('transaction_date must be a valid YYYY-MM-DD date', 400, 'VALIDATION_ERROR', {
        field: 'transaction_date',
      });
    }
    transactionDate = body.transaction_date;
  }

  const payload = {
    type: body.type,
    amount,
    category: body.category,
    description,
  };
  if (transactionDate) {
    payload.transaction_date = transactionDate;
  }
  return payload;
}

function validateTransactionUpdate(body) {
  assertPlainObject(body);

  if (
    body.source !== undefined ||
    body.statement_id !== undefined ||
    body.statement_row_index !== undefined
  ) {
    throw new AppError(
      'Transaction provenance fields (source, statement_id, statement_row_index) cannot be modified',
      403,
      'FORBIDDEN_PROVENANCE_FIELDS'
    );
  }

  const updates = {};

  if (body.type !== undefined) {
    if (!TRANSACTION_TYPES.includes(body.type)) {
      throw new AppError(`type must be one of: ${TRANSACTION_TYPES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'type',
      });
    }
    updates.type = body.type;
  }
  if (body.amount !== undefined) {
    updates.amount = parsePositiveNumber(body.amount, 'amount');
  }
  if (body.category !== undefined) {
    if (typeof body.category !== 'string' || !body.category.trim()) {
      throw new AppError('category must be a non-empty string', 400, 'VALIDATION_ERROR', {
        field: 'category',
      });
    }
    updates.category = body.category.trim();
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      throw new AppError('description must be a string', 400, 'VALIDATION_ERROR', { field: 'description' });
    }
    updates.description = body.description.trim();
  }
  if (body.transaction_date !== undefined) {
    if (!isValidCalendarDate(body.transaction_date)) {
      throw new AppError('transaction_date must be a valid YYYY-MM-DD date', 400, 'VALIDATION_ERROR', {
        field: 'transaction_date',
      });
    }
    updates.transaction_date = body.transaction_date;
  }

  if (updates.type && updates.category) {
    validateCategoryForType(updates.type, updates.category);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid transaction fields provided for update', 400, 'VALIDATION_ERROR');
  }

  return updates;
}

// ============================================================================
// BUDGETS VALIDATORS
// ============================================================================
function validateBudgetFilters(query = {}) {
  const filters = {};

  if (query.month_year !== undefined && query.month_year !== '') {
    if (typeof query.month_year !== 'string' || !MONTH_YEAR_REGEX.test(query.month_year)) {
      throw new AppError('month_year must be in YYYY-MM format', 400, 'VALIDATION_ERROR', {
        field: 'month_year',
      });
    }
    filters.month_year = query.month_year;
  }

  if (query.category !== undefined && query.category !== '') {
    if (!BUDGET_CATEGORIES.includes(query.category)) {
      throw new AppError(`category must be one of: ${BUDGET_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'category',
      });
    }
    filters.category = query.category;
  }

  return filters;
}

function validateBudgetCreate(body) {
  assertPlainObject(body);

  if (typeof body.month_year !== 'string' || !MONTH_YEAR_REGEX.test(body.month_year)) {
    throw new AppError('month_year is required and must be in YYYY-MM format', 400, 'VALIDATION_ERROR', {
      field: 'month_year',
    });
  }

  const category = body.category === undefined ? 'overall' : body.category;
  if (!BUDGET_CATEGORIES.includes(category)) {
    throw new AppError(`category must be one of: ${BUDGET_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR', {
      field: 'category',
    });
  }

  const limitAmount = parseNonNegativeNumber(body.limit_amount, 'limit_amount');

  return {
    month_year: body.month_year,
    category,
    limit_amount: limitAmount,
  };
}

function validateBudgetUpdate(body) {
  assertPlainObject(body);
  const updates = {};

  if (body.month_year !== undefined) {
    if (typeof body.month_year !== 'string' || !MONTH_YEAR_REGEX.test(body.month_year)) {
      throw new AppError('month_year must be in YYYY-MM format', 400, 'VALIDATION_ERROR', {
        field: 'month_year',
      });
    }
    updates.month_year = body.month_year;
  }

  if (body.category !== undefined) {
    if (!BUDGET_CATEGORIES.includes(body.category)) {
      throw new AppError(`category must be one of: ${BUDGET_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'category',
      });
    }
    updates.category = body.category;
  }

  if (body.limit_amount !== undefined) {
    updates.limit_amount = parseNonNegativeNumber(body.limit_amount, 'limit_amount');
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid budget fields provided for update', 400, 'VALIDATION_ERROR');
  }

  return updates;
}

// ============================================================================
// SAVINGS GOALS VALIDATORS
// ============================================================================
function validateSavingsGoalFilters(query = {}) {
  const filters = {};
  if (query.status !== undefined && query.status !== '') {
    if (!SAVINGS_GOAL_STATUSES.includes(query.status)) {
      throw new AppError(`status must be one of: ${SAVINGS_GOAL_STATUSES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'status',
      });
    }
    filters.status = query.status;
  }
  return filters;
}

function validateSavingsGoalCreate(body) {
  assertPlainObject(body);

  if (!isNonEmptyString(body.title)) {
    throw new AppError('title must be a non-empty string', 400, 'VALIDATION_ERROR', { field: 'title' });
  }

  const targetAmount = parsePositiveNumber(body.target_amount, 'target_amount');
  const currentAmount = body.current_amount === undefined
    ? 0
    : parseNonNegativeNumber(body.current_amount, 'current_amount');

  let targetDate = null;
  if (body.target_date !== undefined && body.target_date !== null) {
    if (!isValidCalendarDate(body.target_date)) {
      throw new AppError('target_date must be a valid YYYY-MM-DD date or null', 400, 'VALIDATION_ERROR', {
        field: 'target_date',
      });
    }
    targetDate = body.target_date;
  }

  const status = resolveSavingsGoalStatus(currentAmount, targetAmount, body.status);

  return {
    title: body.title.trim(),
    target_amount: targetAmount,
    current_amount: currentAmount,
    target_date: targetDate,
    status,
  };
}

function validateSavingsGoalUpdate(body) {
  assertPlainObject(body);
  const updates = {};

  if (body.title !== undefined) {
    if (!isNonEmptyString(body.title)) {
      throw new AppError('title must be a non-empty string', 400, 'VALIDATION_ERROR', { field: 'title' });
    }
    updates.title = body.title.trim();
  }

  if (body.target_amount !== undefined) {
    updates.target_amount = parsePositiveNumber(body.target_amount, 'target_amount');
  }

  if (body.current_amount !== undefined) {
    updates.current_amount = parseNonNegativeNumber(body.current_amount, 'current_amount');
  }

  if (body.target_date !== undefined) {
    if (body.target_date !== null && !isValidCalendarDate(body.target_date)) {
      throw new AppError('target_date must be a valid YYYY-MM-DD date or null', 400, 'VALIDATION_ERROR', {
        field: 'target_date',
      });
    }
    updates.target_date = body.target_date;
  }

  if (body.status !== undefined) {
    if (!SAVINGS_GOAL_STATUSES.includes(body.status)) {
      throw new AppError(`status must be one of: ${SAVINGS_GOAL_STATUSES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'status',
      });
    }
    updates.status = body.status;
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid savings goal fields provided for update', 400, 'VALIDATION_ERROR');
  }

  return updates;
}

module.exports = {
  MAX_NUMERIC_12_2,
  BANK_STATEMENT_EDITABLE_FIELDS,
  BANK_STATEMENT_IMMUTABLE_FIELDS,
  hasAtMostTwoDecimals,
  isValidCalendarDate,
  validateCategoryForType,
  validateTransactionUpdateForSource,
  resolveSavingsGoalStatus,
  getMonthDateRange,
  validateTransactionFilters,
  validateTransactionCreate,
  validateTransactionUpdate,
  validateBudgetFilters,
  validateBudgetCreate,
  validateBudgetUpdate,
  validateSavingsGoalFilters,
  validateSavingsGoalCreate,
  validateSavingsGoalUpdate,
};
