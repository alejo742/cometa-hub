// Currency-safe money helpers. Amounts are integers in minor units with an explicit currency.
// Different currencies are never summed together.

export const CURRENCY_EXPONENT = {
  PEN: 2,
  USD: 2,
  EUR: 2,
  CLP: 0,
  JPY: 0,
} as const;

export type CurrencyCode = keyof typeof CURRENCY_EXPONENT;

export interface Money {
  amountMinor: number;
  currency: CurrencyCode;
}

export const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_EXPONENT) as CurrencyCode[];

export function isCurrencyCode(value: string): value is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENT, value);
}

export class CurrencyMismatchError extends Error {
  constructor(a: CurrencyCode, b: CurrencyCode) {
    super(`No se pueden combinar ${a} y ${b} sin una conversión explícita.`);
    this.name = 'CurrencyMismatchError';
  }
}

export function money(amountMinor: number, currency: CurrencyCode): Money {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError('El monto debe ser un entero en unidades menores.');
  }
  return { amountMinor, currency };
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtractMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

/** Groups amounts by currency. Returns one total per currency, never a cross-currency sum. */
export function totalsByCurrency(items: readonly Money[]): Money[] {
  const totals = new Map<CurrencyCode, number>();
  for (const item of items) {
    const next = (totals.get(item.currency) ?? 0) + item.amountMinor;
    if (!Number.isSafeInteger(next)) throw new RangeError('Total fuera de rango.');
    totals.set(item.currency, next);
  }
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amountMinor]) => ({ currency, amountMinor }));
}

export type ParseMoneyResult =
  | { ok: true; value: Money }
  | { ok: false; error: string };

/** Parses a user-typed major-unit amount like "123.45" or "123,45" into minor units without floats. */
export function parseMajorToMinor(input: string, currency: CurrencyCode): ParseMoneyResult {
  const exponent = CURRENCY_EXPONENT[currency];
  const trimmed = input.trim().replace(/\s/g, '');
  if (trimmed === '') return { ok: false, error: 'Escribe un monto.' };
  const normalized = trimmed.replace(',', '.');
  const match = /^(\d+)(?:\.(\d+))?$/.exec(normalized);
  if (!match) return { ok: false, error: 'Usa solo números y, si hace falta, un separador decimal.' };
  const [, whole, fraction = ''] = match;
  if (fraction.length > exponent) {
    return {
      ok: false,
      error: exponent === 0 ? `${currency} no usa decimales.` : `${currency} admite hasta ${exponent} decimales.`,
    };
  }
  const minor = Number(whole) * 10 ** exponent + Number(fraction.padEnd(exponent, '0') || '0');
  if (!Number.isSafeInteger(minor)) return { ok: false, error: 'El monto es demasiado grande.' };
  return { ok: true, value: { amountMinor: minor, currency } };
}

export function minorToMajorString(m: Money): string {
  const exponent = CURRENCY_EXPONENT[m.currency];
  if (exponent === 0) return String(m.amountMinor);
  const sign = m.amountMinor < 0 ? '-' : '';
  const abs = Math.abs(m.amountMinor);
  const whole = Math.floor(abs / 10 ** exponent);
  const fraction = String(abs % 10 ** exponent).padStart(exponent, '0');
  return `${sign}${whole}.${fraction}`;
}

export function formatMoney(m: Money, locale = 'es-PE'): string {
  const exponent = CURRENCY_EXPONENT[m.currency];
  // Intl receives a major-unit number only for display; arithmetic stays in integers.
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: m.currency,
    currencyDisplay: 'code',
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(m.amountMinor / 10 ** exponent);
}
