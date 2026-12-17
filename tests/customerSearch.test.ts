import { expect, it } from 'vitest';
import { searchCustomers } from '../src/utils/customerSearch';

const bich = { id: '1', fullName: 'Trần Thị Bích', phone: '0988777666', identityNo: '060205011415' };
const other = { id: '2', fullName: 'Trần Thị Bích', phone: '0912345678' };
const customers = [other, bich, { id: '3', fullName: 'Đỗ An' }];

it.each(['0988777', '0988 777 666', '0988-777-666', '+84988777666', '1415'])('identifies the right customer by %s', query => {
  expect(searchCustomers(customers, query)).toEqual([bich]);
});

it.each(['Trần Thị Bích', 'tran thi bich', 'BICH', 'tran bich'])('preserves namesakes for %s', query => {
  expect(searchCustomers(customers, query)).toEqual([other, bich]);
});

it('ranks exact before prefix and partial across 1000 records', () => {
  const data = Array.from({ length: 997 }, (_, i) => ({ id: String(i + 10), fullName: 'Khách ' + i }));
  const matches = ['Lê Đỗ', 'Đỗ An', 'Đỗ'].map((fullName, i) => ({ id: String(i), fullName }));
  expect(searchCustomers([...data, ...matches], 'do')).toEqual(matches.reverse());
  expect(searchCustomers(customers, '99999')).toEqual([]);
});
