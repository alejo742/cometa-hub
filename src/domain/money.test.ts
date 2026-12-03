import { describe, expect, it } from 'vitest';
import { addMoney, CurrencyMismatchError, formatMoney, minorToMajorString, money, parseMajorToMinor, totalsByCurrency } from './money';

describe('money', () => {
  it('keeps totals separate per currency', () => {
    const totals = totalsByCurrency([money(1050, 'USD'), money(250000, 'CLP'), money(1, 'USD'), money(990, 'PEN')]);
    expect(totals).toEqual([
      { currency: 'CLP', amountMinor: 250000 },
      { currency: 'PEN', amountMinor: 990 },
      { currency: 'USD', amountMinor: 1051 },
    ]);
  });
  it('refuses to add different currencies', () => {
    expect(() => addMoney(money(100, 'USD'), money(100, 'PEN'))).toThrow(CurrencyMismatchError);
  });
  it('rejects non-integer minor units', () => {
    expect(() => money(10.5, 'USD')).toThrow(RangeError);
  });
  it('parses major units without floating point error', () => {
    expect(parseMajorToMinor('0.29', 'USD')).toEqual({ ok: true, value: { amountMinor: 29, currency: 'USD' } });
    expect(parseMajorToMinor('87,4', 'PEN')).toEqual({ ok: true, value: { amountMinor: 8740, currency: 'PEN' } });
    expect(parseMajorToMinor('48000', 'CLP')).toEqual({ ok: true, value: { amountMinor: 48000, currency: 'CLP' } });
    expect(parseMajorToMinor('1.5', 'CLP').ok).toBe(false);
    expect(parseMajorToMinor('1.234', 'USD').ok).toBe(false);
    expect(parseMajorToMinor('abc', 'USD').ok).toBe(false);
  });
  it('round-trips and formats with explicit currency', () => {
    expect(minorToMajorString(money(8740, 'USD'))).toBe('87.40');
    expect(formatMoney(money(8740, 'USD'))).toContain('USD');
    expect(formatMoney(money(250000, 'CLP'))).toContain('CLP');
  });
});
