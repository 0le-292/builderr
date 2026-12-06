import { describe, expect, it } from 'vitest';
import { formatNumber, formatNumberExact } from '../src/renderer/src/i18n/i18n';
import { readNumber } from '../src/shared/validation';

describe('number formatting', () => {
  it.each([0.1234567, 1200000.5, -0.0000001, 123456789.123456789, 1e15, -42, 0, 1.23e-25,
    1e-101, -1e-101, 1e21, 1.7976931348623157e308, 5e-324, 0.1])(
    'writes %d for editing so that reading it back gives the same number',
    (n) => {
      expect(readNumber(formatNumberExact(n))).toEqual({ value: n });
    },
  );

  it('writes numbers for editing in the authors\' format, without rounding', () => {
    expect(formatNumberExact(0.1234567)).toBe('0,1234567');
    expect(formatNumberExact(1200000.5)).toBe('1.200.000,5');
    expect(formatNumberExact(-0.0000001)).toBe('-0,0000001');
  });

  it('still rounds the shown value to six places', () => {
    expect(formatNumber(0.1234567)).toBe('0,123457');
  });
});
