import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MoveInHandoverModal } from '../src/components/contracts/MoveInHandoverModal';
import { MoveOutHandoverModal } from '../src/components/contracts/MoveOutHandoverModal';
import { rentalContractApi as api } from '../src/services/rentalContractApi';
import type { HandoverReport, HandoverTemplate, HandoverType } from '../src/types/handover';
import type { RentalContract } from '../src/types/rentalContract';

const time = '2026-06-01T08:00:00Z';
const contract: RentalContract = {
  id: 'contract', contractNumber: 'HD-01', status: 'ACTIVE', customerId: 'customer', customerName: 'Minh',
  startDate: '2026-01-01', endDate: '2026-12-31', depositRequired: 1000000, cycleMonths: 1,
  billingAnchor: 1, tenancies: [], createdAt: time, updatedAt: time, currentRoomCode: '101',
};
const template: HandoverTemplate = {
  contractId: contract.id, contractNumber: contract.contractNumber, roomId: 'room', roomCode: '101',
  roomName: 'Phòng 101', startDate: contract.startDate, endDate: contract.endDate, hasConfirmedMoveIn: false,
  availableAssets: [{ assetId: 'desk', assetName: 'Bàn học', currentCondition: 'GOOD', initialCondition: 'GOOD' }],
  availableServices: [{ serviceId: 'power', serviceName: 'Công tơ A', unit: 'kWh', initialIndex: 10 }],
};
function report(type: HandoverType, confirmed: boolean): HandoverReport {
  return {
    ...template, type, confirmed, id: 'record', tenancyId: 'tenant', occurredAt: time, recordedAt: time,
    roomCondition: 'Sạch sẽ', assetItems: [{ assetId: 'desk', assetName: 'Bàn học', condition: 'GOOD' }],
    meterItems: [{ serviceId: 'power', indexValue: 12, serviceName: 'Công tơ A', unit: 'kWh' }],
  };
}
async function open(type: HandoverType, data: Partial<HandoverTemplate> = {}) {
  const Modal = type === 'MOVE_IN' ? MoveInHandoverModal : MoveOutHandoverModal;
  vi.spyOn(api, 'getHandoverTemplate').mockResolvedValue({ ...template, hasConfirmedMoveIn: type === 'MOVE_OUT', ...data });
  const onSuccess = vi.fn();
  const onClose = vi.fn();
  render(<Modal isOpen contract={contract} onSuccess={onSuccess} onClose={onClose} />);
  await screen.findByText(/Bàn học/);
  expect(api.getHandoverTemplate).toHaveBeenCalledWith(contract.id, type);
  return { onSuccess, onClose };
}
function click(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

describe.each(['MOVE_IN', 'MOVE_OUT'] as const)('%s handover', type => {
  it('blocks negative readings but accepts zero when saving a draft', async () => {
    const saved = report(type, false);
    const create = vi.spyOn(api, 'createHandoverReport').mockResolvedValue(saved);
    const { onSuccess, onClose } = await open(type);
    const meter = screen.getByRole('spinbutton');
    fireEvent.change(meter, { target: { value: '-1' } });
    click(/Lưu nháp/);
    expect(create).not.toHaveBeenCalled();
    fireEvent.change(meter, { target: { value: '0' } });
    click(/Lưu nháp/);
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(saved));
    expect(create).toHaveBeenCalledWith(contract.id, expect.objectContaining({
      type, confirmed: false, meterItems: [{ serviceId: 'power', indexValue: 0 }],
    }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('restores an existing draft and updates it only after confirmation', async () => {
    const draftReport = report(type, false);
    const saved = report(type, true);
    const update = vi.spyOn(api, 'updateDraftHandoverReport').mockResolvedValue(saved);
    const { onSuccess } = await open(type, { draftReport });
    expect(screen.getByDisplayValue('Sạch sẽ')).toBeTruthy();
    expect(screen.getByDisplayValue('12')).toBeTruthy();
    click(/Xác nhận bàn giao/);
    expect(update).not.toHaveBeenCalled();
    click(/Đồng ý xác nhận/);
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(saved));
    expect(update).toHaveBeenCalledWith(contract.id, draftReport.id, expect.objectContaining({
      type, confirmed: true, roomCondition: 'Sạch sẽ',
    }));
  });

  it('removes editing actions for a locked report', async () => {
    await open(type, { confirmedReport: report(type, true) });
    expect(screen.queryByRole('button', { name: /Lưu nháp|Xác nhận bàn giao/ })).toBeNull();
  });
});

it('rejects move-out readings below the move-in index', async () => {
  const update = vi.spyOn(api, 'updateDraftHandoverReport');
  await open('MOVE_OUT', { draftReport: report('MOVE_OUT', false) });
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '9' } });
  click(/Xác nhận bàn giao/);
  click(/Đồng ý xác nhận/);
  expect(screen.getByText(/Chỉ số chốt không được nhỏ hơn/)).toBeTruthy();
  expect(update).not.toHaveBeenCalled();
});
