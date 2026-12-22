import { describe, expect, it } from 'vitest';
import {
  caretOffsetForDigitCount,
  clampVndDigits,
  formatVndInput,
  MAX_ROOM_PRICE,
  parseVndInput,
  parseVndNumber,
} from '../src/utils/vndInput';

describe('vndInput', () => {
  describe('formatVndInput', () => {
    it('formats integers with dot thousands separators', () => {
      expect(formatVndInput(0)).toBe('0');
      expect(formatVndInput(500)).toBe('500');
      expect(formatVndInput(1000)).toBe('1.000');
      expect(formatVndInput(4500000)).toBe('4.500.000');
      expect(formatVndInput(1250000000)).toBe('1.250.000.000');
    });

    it('returns empty string for empty or non-finite values', () => {
      expect(formatVndInput('')).toBe('');
      expect(formatVndInput(Number.NaN)).toBe('');
      expect(formatVndInput(Number.POSITIVE_INFINITY)).toBe('');
    });

    it('normalizes negative or fractional numbers to non-negative integers', () => {
      expect(formatVndInput(-1500)).toBe('0');
      expect(formatVndInput(4500000.9)).toBe('4.500.000');
    });
  });

  describe('parseVndInput', () => {
    it('strips non-digit characters and parses integer amount', () => {
      expect(parseVndInput('')).toBe('');
      expect(parseVndInput('abc')).toBe('');
      expect(parseVndInput('0')).toBe('0');
      expect(parseVndInput('4.500.000')).toBe('4500000');
      expect(parseVndInput('5,000,000 đ')).toBe('5000000');
      expect(parseVndInput('0004500')).toBe('4500');
    });

    it('preserves all digits beyond safe integer precision', () => {
      const parsed = parseVndInput('999999999999999999');
      expect(parsed).toBe('999999999999999999');
      expect(formatVndInput(parsed)).toBe('999.999.999.999.999.999');
    });
  });

  describe('caretOffsetForDigitCount', () => {
    it('maps digit count before cursor to formatted string offset', () => {
      expect(caretOffsetForDigitCount('4.500.000', 0)).toBe(0);
      expect(caretOffsetForDigitCount('4.500.000', 1)).toBe(1);
      expect(caretOffsetForDigitCount('45.200.000', 3)).toBe(4);
      expect(caretOffsetForDigitCount('4.500.000', 7)).toBe(9);
      expect(caretOffsetForDigitCount('4.500.000', 99)).toBe(9);
    });
  });

  describe('clampVndDigits & parseVndNumber', () => {
    it('clamps values exceeding max to MAX_ROOM_PRICE', () => {
      expect(clampVndDigits('1000000', MAX_ROOM_PRICE)).toBe('1000000');
      expect(clampVndDigits('1000000000000', MAX_ROOM_PRICE)).toBe(String(MAX_ROOM_PRICE));
      expect(clampVndDigits('', MAX_ROOM_PRICE)).toBe('');
    });

    it('parses formatted or digit strings to numbers safely', () => {
      expect(parseVndNumber('')).toBe(0);
      expect(parseVndNumber('1000000')).toBe(1000000);
      expect(parseVndNumber('4.500.000')).toBe(4500000);
    });
  });
});
