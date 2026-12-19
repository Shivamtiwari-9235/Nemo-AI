export function formatMoney(value) {
  if (value === null || value === undefined || value === '') {
    return 'Not set';
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return String(value);
  }
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatHiddenBalance(value, hidden) {
  return hidden ? '••••' : formatMoney(value);
}

export function formatMoneyAccessibility(value) {
  const formatted = formatMoney(value);
  return formatted === 'Not set' ? formatted : `${formatted} INR`;
}

export function formatMonth(monthYear) {
  if (typeof monthYear !== 'string') return '';
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(monthYear);
  if (!match) return monthYear;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatDate(dateValue) {
  if (typeof dateValue !== 'string' || !dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return dateValue;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatMonthYear(monthYear) {
  return formatMonth(monthYear);
}

export function formatBasisLabel(basis) {
  if (basis === 'actual') return 'Actual';
  if (basis === 'estimated') return 'Estimated';
  if (basis === 'calculated') return 'Calculated';
  return 'Unverified';
}
