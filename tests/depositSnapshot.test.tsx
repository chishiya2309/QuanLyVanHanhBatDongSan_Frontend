import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DepositContractDetailDrawer } from '../src/components/contracts/DepositContractDetailDrawer';
import type { DepositContract } from '../src/types/depositContract';

const contract: DepositContract = {
  id: '1', contractNumber: 'HDC-1', status: 'RESERVED', customerId: '2',
  customerName: 'Lê Hoàng Nam', customerPhone: '0999888777', roomId: '3',
  roomCode: 'P105', roomName: '105', buildingName: 'A', floorLevel: 1,
  amountRequired: 12500000, reservedFrom: '2026-12-16', moveInDate: '2027-01-05',
  createdAt: '2026-12-16', updatedAt: '2026-12-16',
};

function show(partySnapshot?: DepositContract['partySnapshot']) {
  render(<DepositContractDetailDrawer contract={{ ...contract, partySnapshot }}
    isOpen onClose={vi.fn()} onEdit={vi.fn()} />);
}

it('UC24_FUNC_004 separates the original phone from the current profile', () => {
  show({ customerName: contract.customerName, phone: '0911222333' });
  expect(screen.getByText('0911222333')).toBeTruthy();
  expect(screen.getByText('SĐT hiện tại: 0999888777')).toBeTruthy();
  expect(screen.getByRole('link', { name: /Xem hồ sơ/ }).getAttribute('href')).toContain('/customers/2');
});

it('does not repeat unchanged contact information', () => {
  show({ customerName: contract.customerName, phone: contract.customerPhone });
  expect(screen.queryByText(/SĐT hiện tại/)).toBeNull();
});

it('warns when the historical record is unavailable', () => {
  show();
  expect(screen.getByRole('alert').textContent).toContain('thiếu thông tin');
  expect(screen.queryByText('0999888777')).toBeNull();
});

it('UC24_UX_005 displays Vietnamese dates and currency across years', () => {
  show();
  expect(screen.getByText('16/12/2026')).toBeTruthy();
  expect(screen.getByText('05/01/2027')).toBeTruthy();
  expect(screen.getByText('12.500.000 VNĐ')).toBeTruthy();
});
