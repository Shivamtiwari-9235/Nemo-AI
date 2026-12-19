const AppError = require('../utils/AppError');
const {
  INCOME_CATEGORIES,
  INCOME_FREQUENCIES,
  EXPENSE_CATEGORIES,
  COMMITMENT_TYPES,
  COMMITMENT_FREQUENCIES,
  PROFILE_UPDATABLE_FIELDS,
  ONBOARDING_SECTION_KEYS,
  NOTIFICATION_PREF_KEYS,
} = require('../config/constants');
const { isNonEmptyString } = require('./requestValidators');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function assertPlainObject(body, label = 'Request body') {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(`${label} must be a valid JSON object`, 400, 'INVALID_BODY');
  }
}

function parseNonNegativeNumber(value, fieldName) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new AppError(`${fieldName} must be a finite number greater than or equal to 0`, 400, 'VALIDATION_ERROR', {
      field: fieldName,
    });
  }
  return Math.round(value * 100) / 100;
}

function validateSignupPayload(body) {
  assertPlainObject(body);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const fullName = body.full_name === undefined ? '' : typeof body.full_name === 'string' ? body.full_name.trim() : null;

  if (!email || !EMAIL_REGEX.test(email)) {
    throw new AppError('A valid email address is required', 400, 'VALIDATION_ERROR', { field: 'email' });
  }
  if (password.length < 8) {
    throw new AppError('Password must be at least 8 characters long', 400, 'VALIDATION_ERROR', { field: 'password' });
  }
  if (fullName === null) {
    throw new AppError('full_name must be a string', 400, 'VALIDATION_ERROR', { field: 'full_name' });
  }
  return { email, password, full_name: fullName };
}

function validateLoginPayload(body) {
  assertPlainObject(body);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    throw new AppError('A valid email address is required', 400, 'VALIDATION_ERROR', { field: 'email' });
  }
  if (!password) {
    throw new AppError('Password is required', 400, 'VALIDATION_ERROR', { field: 'password' });
  }
  return { email, password };
}

function validateProfileUpdate(body) {
  assertPlainObject(body);
  const updates = {};

  for (const field of PROFILE_UPDATABLE_FIELDS) {
    if (body[field] === undefined) continue;
    const value = body[field];

    if (field === 'full_name') {
      if (typeof value !== 'string') {
        throw new AppError('full_name must be a string', 400, 'VALIDATION_ERROR', { field });
      }
      updates.full_name = value.trim();
    } else if (field === 'age_range' || field === 'employment_status' || field === 'occupation') {
      if (value !== null && typeof value !== 'string') {
        throw new AppError(`${field} must be a string or null`, 400, 'VALIDATION_ERROR', { field });
      }
      updates[field] = value === null ? null : value.trim();
    } else if (field === 'currency') {
      if (typeof value !== 'string') {
        throw new AppError('currency must be a 3 to 5 character string', 400, 'VALIDATION_ERROR', { field });
      }
      const code = value.trim().toUpperCase();
      if (code.length < 3 || code.length > 5) {
        throw new AppError('currency must be between 3 and 5 characters', 400, 'VALIDATION_ERROR', { field });
      }
      updates.currency = code;
    } else if (field === 'financial_goals' || field === 'financial_challenges') {
      if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
        throw new AppError(`${field} must be an array of strings`, 400, 'VALIDATION_ERROR', { field });
      }
      updates[field] = value.map((item) => item.trim()).filter(Boolean);
    } else if (field === 'notification_prefs') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new AppError('notification_prefs must be a JSON object', 400, 'VALIDATION_ERROR', { field });
      }
      const cleanPrefs = {};
      for (const [key, prefVal] of Object.entries(value)) {
        if (!NOTIFICATION_PREF_KEYS.includes(key)) {
          throw new AppError(`Invalid notification_prefs key: ${key}`, 400, 'VALIDATION_ERROR', { field });
        }
        if (typeof prefVal !== 'boolean') {
          throw new AppError(`notification_prefs.${key} must be a boolean`, 400, 'VALIDATION_ERROR', { field });
        }
        cleanPrefs[key] = prefVal;
      }
      updates.notification_prefs = cleanPrefs;
    }
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid updatable profile fields provided', 400, 'VALIDATION_ERROR');
  }

  return updates;
}

function validateIncomeCreate(body) {
  assertPlainObject(body);
  if (!isNonEmptyString(body.source_name)) {
    throw new AppError('source_name must be a non-empty string', 400, 'VALIDATION_ERROR', { field: 'source_name' });
  }
  const category = body.category === undefined ? 'salary' : body.category;
  if (!INCOME_CATEGORIES.includes(category)) {
    throw new AppError(`category must be one of: ${INCOME_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR', { field: 'category' });
  }
  const amount = parseNonNegativeNumber(body.amount, 'amount');
  const frequency = body.frequency === undefined ? 'monthly' : body.frequency;
  if (!INCOME_FREQUENCIES.includes(frequency)) {
    throw new AppError(`frequency must be one of: ${INCOME_FREQUENCIES.join(', ')}`, 400, 'VALIDATION_ERROR', { field: 'frequency' });
  }
  if (body.is_primary !== undefined && typeof body.is_primary !== 'boolean') {
    throw new AppError('is_primary must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_primary' });
  }
  if (body.is_estimate !== undefined && typeof body.is_estimate !== 'boolean') {
    throw new AppError('is_estimate must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_estimate' });
  }

  return {
    source_name: body.source_name.trim(),
    category,
    amount,
    frequency,
    is_primary: body.is_primary ?? false,
    is_estimate: body.is_estimate ?? true,
  };
}

function validateIncomeUpdate(body) {
  assertPlainObject(body);
  const updates = {};

  if (body.source_name !== undefined) {
    if (!isNonEmptyString(body.source_name)) {
      throw new AppError('source_name must be a non-empty string', 400, 'VALIDATION_ERROR', { field: 'source_name' });
    }
    updates.source_name = body.source_name.trim();
  }
  if (body.category !== undefined) {
    if (!INCOME_CATEGORIES.includes(body.category)) {
      throw new AppError(`category must be one of: ${INCOME_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR', { field: 'category' });
    }
    updates.category = body.category;
  }
  if (body.amount !== undefined) {
    updates.amount = parseNonNegativeNumber(body.amount, 'amount');
  }
  if (body.frequency !== undefined) {
    if (!INCOME_FREQUENCIES.includes(body.frequency)) {
      throw new AppError(`frequency must be one of: ${INCOME_FREQUENCIES.join(', ')}`, 400, 'VALIDATION_ERROR', { field: 'frequency' });
    }
    updates.frequency = body.frequency;
  }
  if (body.is_primary !== undefined) {
    if (typeof body.is_primary !== 'boolean') {
      throw new AppError('is_primary must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_primary' });
    }
    updates.is_primary = body.is_primary;
  }
  if (body.is_estimate !== undefined) {
    if (typeof body.is_estimate !== 'boolean') {
      throw new AppError('is_estimate must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_estimate' });
    }
    updates.is_estimate = body.is_estimate;
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid income fields provided for update', 400, 'VALIDATION_ERROR');
  }
  return updates;
}

function validateExpenseEstimateCreate(body) {
  assertPlainObject(body);
  if (!EXPENSE_CATEGORIES.includes(body.category)) {
    throw new AppError(`category must be one of: ${EXPENSE_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR', { field: 'category' });
  }
  const monthlyAmount = parseNonNegativeNumber(body.monthly_amount, 'monthly_amount');
  return {
    category: body.category,
    monthly_amount: monthlyAmount,
  };
}

function validateExpenseEstimateUpdate(body) {
  assertPlainObject(body);
  const updates = {};
  if (body.category !== undefined) {
    if (!EXPENSE_CATEGORIES.includes(body.category)) {
      throw new AppError(`category must be one of: ${EXPENSE_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR', { field: 'category' });
    }
    updates.category = body.category;
  }
  if (body.monthly_amount !== undefined) {
    updates.monthly_amount = parseNonNegativeNumber(body.monthly_amount, 'monthly_amount');
  }
  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid expense estimate fields provided for update', 400, 'VALIDATION_ERROR');
  }
  return updates;
}

function validateFinancialSnapshotPayload(body, { requireAtLeastOne = false } = {}) {
  assertPlainObject(body);
  const updates = {};

  if (body.current_savings_balance !== undefined) {
    updates.current_savings_balance = parseNonNegativeNumber(
      body.current_savings_balance,
      'current_savings_balance'
    );
  }
  if (body.total_outstanding_debt !== undefined) {
    updates.total_outstanding_debt = parseNonNegativeNumber(
      body.total_outstanding_debt,
      'total_outstanding_debt'
    );
  }
  if (body.is_savings_estimate !== undefined) {
    if (typeof body.is_savings_estimate !== 'boolean') {
      throw new AppError('is_savings_estimate must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_savings_estimate' });
    }
    updates.is_savings_estimate = body.is_savings_estimate;
  }
  if (body.is_debt_estimate !== undefined) {
    if (typeof body.is_debt_estimate !== 'boolean') {
      throw new AppError('is_debt_estimate must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_debt_estimate' });
    }
    updates.is_debt_estimate = body.is_debt_estimate;
  }

  if (requireAtLeastOne && Object.keys(updates).length === 0) {
    throw new AppError('No valid financial snapshot fields provided', 400, 'VALIDATION_ERROR');
  }
  return updates;
}

function validateCommitmentCreate(body) {
  assertPlainObject(body);
  if (!COMMITMENT_TYPES.includes(body.commitment_type)) {
    throw new AppError(
      `commitment_type must be one of: ${COMMITMENT_TYPES.join(', ')}`,
      400,
      'VALIDATION_ERROR',
      { field: 'commitment_type' }
    );
  }
  if (body.label !== undefined && typeof body.label !== 'string') {
    throw new AppError('label must be a string', 400, 'VALIDATION_ERROR', { field: 'label' });
  }
  const amount = parseNonNegativeNumber(body.amount, 'amount');
  const frequency = body.frequency === undefined ? 'monthly' : body.frequency;
  if (!COMMITMENT_FREQUENCIES.includes(frequency)) {
    throw new AppError(
      `frequency must be one of: ${COMMITMENT_FREQUENCIES.join(', ')}`,
      400,
      'VALIDATION_ERROR',
      { field: 'frequency' }
    );
  }
  if (body.is_estimate !== undefined && typeof body.is_estimate !== 'boolean') {
    throw new AppError('is_estimate must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_estimate' });
  }

  return {
    commitment_type: body.commitment_type,
    label: body.label ? body.label.trim() : '',
    amount,
    frequency,
    is_estimate: body.is_estimate ?? true,
  };
}

function validateCommitmentUpdate(body) {
  assertPlainObject(body);
  const updates = {};

  if (body.commitment_type !== undefined) {
    if (!COMMITMENT_TYPES.includes(body.commitment_type)) {
      throw new AppError(
        `commitment_type must be one of: ${COMMITMENT_TYPES.join(', ')}`,
        400,
        'VALIDATION_ERROR',
        { field: 'commitment_type' }
      );
    }
    updates.commitment_type = body.commitment_type;
  }
  if (body.label !== undefined) {
    if (typeof body.label !== 'string') {
      throw new AppError('label must be a string', 400, 'VALIDATION_ERROR', { field: 'label' });
    }
    updates.label = body.label.trim();
  }
  if (body.amount !== undefined) {
    updates.amount = parseNonNegativeNumber(body.amount, 'amount');
  }
  if (body.frequency !== undefined) {
    if (!COMMITMENT_FREQUENCIES.includes(body.frequency)) {
      throw new AppError(
        `frequency must be one of: ${COMMITMENT_FREQUENCIES.join(', ')}`,
        400,
        'VALIDATION_ERROR',
        { field: 'frequency' }
      );
    }
    updates.frequency = body.frequency;
  }
  if (body.is_estimate !== undefined) {
    if (typeof body.is_estimate !== 'boolean') {
      throw new AppError('is_estimate must be a boolean', 400, 'VALIDATION_ERROR', { field: 'is_estimate' });
    }
    updates.is_estimate = body.is_estimate;
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid commitment fields provided for update', 400, 'VALIDATION_ERROR');
  }
  return updates;
}

function validateOnboardingProgressUpdate(body) {
  assertPlainObject(body);
  const sectionUpdates = {};
  let hasOnboardingCompleted = false;
  let onboardingCompleted;

  if (body.onboarding_sections_done !== undefined) {
    if (!body.onboarding_sections_done || typeof body.onboarding_sections_done !== 'object' || Array.isArray(body.onboarding_sections_done)) {
      throw new AppError('onboarding_sections_done must be a JSON object', 400, 'VALIDATION_ERROR', {
        field: 'onboarding_sections_done',
      });
    }
    for (const [key, val] of Object.entries(body.onboarding_sections_done)) {
      if (!ONBOARDING_SECTION_KEYS.includes(key)) {
        throw new AppError(`Invalid onboarding section key: ${key}`, 400, 'VALIDATION_ERROR', {
          field: 'onboarding_sections_done',
        });
      }
      if (typeof val !== 'boolean') {
        throw new AppError(`onboarding_sections_done.${key} must be a boolean`, 400, 'VALIDATION_ERROR', {
          field: 'onboarding_sections_done',
        });
      }
      sectionUpdates[key] = val;
    }
  }

  if (body.onboarding_completed !== undefined) {
    if (typeof body.onboarding_completed !== 'boolean') {
      throw new AppError('onboarding_completed must be a boolean', 400, 'VALIDATION_ERROR', {
        field: 'onboarding_completed',
      });
    }
    hasOnboardingCompleted = true;
    onboardingCompleted = body.onboarding_completed;
  }

  if (Object.keys(sectionUpdates).length === 0 && !hasOnboardingCompleted) {
    throw new AppError('Provide onboarding_sections_done and/or onboarding_completed', 400, 'VALIDATION_ERROR');
  }

  return { sectionUpdates, hasOnboardingCompleted, onboardingCompleted };
}

module.exports = {
  validateSignupPayload,
  validateLoginPayload,
  validateProfileUpdate,
  validateIncomeCreate,
  validateIncomeUpdate,
  validateExpenseEstimateCreate,
  validateExpenseEstimateUpdate,
  validateFinancialSnapshotPayload,
  validateCommitmentCreate,
  validateCommitmentUpdate,
  validateOnboardingProgressUpdate,
};
