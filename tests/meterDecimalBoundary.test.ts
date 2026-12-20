import { describe, expect, it } from 'vitest';
import { compareMeterDecimal, meterDecimal, meterDraftErrors } from '../src/utils/meterDecimal';

describe('UC37 · chỉ số công tơ', () => {
  it.each([
    ['  +000.050 ', '0.050'], ['.5', '0.5'], ['000', '0'], ['1E+3', '1E+3'],
    ['-1', null], ['1,5', null], ['1e', null], ['', null],
  ])('chuẩn hóa %s', (input, normalized) => {
    expect(meterDecimal(input)).toBe(normalized);
  });

  it.each([
    ['0e999', '0.000', 0], ['0', '1e-500', -1], ['1e-500', '0', 1],
    ['1.200', '12e-1', 0], ['9007199254740993', '9007199254740992', 1],
    ['1.01', '1.011', -1], ['1e500', '9e499', 1], ['9.99', '10', -1],
  ] as const)('so sánh chính xác %s với %s', (left, right, expected) => {
    expect(compareMeterDecimal(left, right)).toBe(expected);
  });

  it('từ chối chỉ số không hợp lệ thay vì xem như 0', () => {
    expect(() => compareMeterDecimal('', '0')).toThrow('Invalid nonnegative decimal');
    const item = { initialStartAllowed: true, startIndex: null };
    expect(meterDraftErrors(item, { start: '-1', end: '', confirmed: false })).toEqual({
      startIndex: expect.any(String), endIndex: expect.any(String), confirmed: expect.any(String),
    });
  });

  it('dùng chỉ số kỳ trước, chấp nhận sản lượng 0 và chặn chỉ số giảm', () => {
    const item = { initialStartAllowed: false, startIndex: '12.50' };
    const draft = { start: '0', end: '12.5', confirmed: false };
    expect(meterDraftErrors(item, draft)).toEqual({});
    expect(meterDraftErrors(item, { ...draft, end: '12.499' })).toHaveProperty('endIndex');
    expect(meterDraftErrors({ ...item, startIndex: null }, draft)).toHaveProperty('startIndex');
  });
});
