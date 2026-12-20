import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MoveInHandoverModal } from '../src/components/contracts/MoveInHandoverModal';
import { MoveOutHandoverModal } from '../src/components/contracts/MoveOutHandoverModal';
import { ExtendRentalContractModal } from '../src/components/contracts/ExtendRentalContractModal';
import { rentalContractApi, RentalContractApiError } from '../src/services/rentalContractApi';
import type { RentalContract } from '../src/types/rentalContract';
import type { HandoverReport, HandoverTemplate } from '../src/types/handover';

const nowIso = '2026-01-05T08:00:00Z';

const baseContract: RentalContract = {
  id: 'rc-1',
  contractNumber: 'HD-2026-001',
  status: 'ACTIVE',
  customerId: 'cust-1',
  customerName: 'Nguyễn Văn An',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  depositRequired: 5000000,
  cycleMonths: 1,
  billingAnchor: 1,
  createdAt: nowIso,
  updatedAt: nowIso,
  currentRoomCode: 'P101',
  currentRoomId: 'room-1',
  tenancies: [
    {
      id: 'ten-1',
      roomId: 'room-1',
      roomCode: 'P101',
      roomName: 'Phòng 101',
      buildingName: 'Tòa A',
      fromDate: '2026-01-01',
      rent: 4500000,
      startElectricityIndex: 100,
      startWaterIndex: 20,
      handoverNote: 'Mới sơn',
    },
  ],
};

const baseTemplate: HandoverTemplate = {
  availableAssets: [
    { assetId: 'as-1', assetName: 'Máy lạnh Daikin', currentCondition: 'GOOD', initialCondition: 'GOOD', initialNote: 'Mới', note: '' },
    { assetId: 'as-2', assetName: 'Tủ lạnh', currentCondition: 'REPAIRING', initialCondition: 'DAMAGED', note: 'Trầy nhẹ' },
  ],
  availableServices: [
    { serviceId: 'sv-1', serviceName: 'Điện sinh hoạt', unit: 'kWh', systemCode: 'ELECTRICITY', initialIndex: 100 },
    { serviceId: 'sv-2', serviceName: 'Nước máy', unit: 'm3', systemCode: 'WATER', initialIndex: 20 },
  ],
};

const sampleReport: HandoverReport = {
  id: 'rep-1',
  rentalContractId: 'rc-1',
  contractNumber: 'HD-2026-001',
  roomCode: 'P101',
  type: 'MOVE_OUT',
  occurredAt: nowIso,
  roomCondition: 'Phòng sạch sẽ',
  confirmed: true,
  assetItems: [
    { assetId: 'as-1', assetName: 'Máy lạnh Daikin', condition: 'GOOD', note: 'Ổn định' },
    { assetId: 'as-2', assetName: 'Tủ lạnh', condition: 'DAMAGED', note: 'Vỡ ngăn đá' },
  ],
  meterItems: [
    { serviceId: 'sv-1', serviceName: 'Điện sinh hoạt', unit: 'kWh', systemCode: 'ELECTRICITY', indexValue: 180 },
    { serviceId: 'sv-2', serviceName: 'Nước máy', unit: 'm3', systemCode: 'WATER', indexValue: 35 },
  ],
  meterConsumptions: [
    { serviceId: 'sv-1', serviceName: 'Điện sinh hoạt', unit: 'kWh', finalIndex: 180, consumption: 80 },
  ],
  damagedAssetsSummary: 'Tủ lạnh: Vỡ ngăn đá',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MoveInHandoverModal (UC27 / UC34)', () => {
  it('UC27_ALT_001 [EP][Happy] creates draft, validates negative meter BVA and confirms new move-in report', async () => {
    vi.spyOn(rentalContractApi, 'getHandoverTemplate').mockResolvedValue(baseTemplate);
    const createSpy = vi.spyOn(rentalContractApi, 'createHandoverReport').mockResolvedValue({
      ...sampleReport,
      type: 'MOVE_IN',
      confirmed: false,
    });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <MoveInHandoverModal
        isOpen
        contract={baseContract}
        onClose={onClose}
        onSuccess={onSuccess}
        onSessionExpired={vi.fn()}
      />
    );

    await screen.findByText('Máy lạnh Daikin');

    // Update asset condition and note
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'DAMAGED' } });

    // BVA: negative meter index rejected
    const meterInputs = screen.getAllByRole('spinbutton');
    fireEvent.change(meterInputs[0], { target: { value: '-5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await screen.findByText(/Chỉ số công tơ không được âm/);
    expect(createSpy).not.toHaveBeenCalled();

    // Valid meter index -> save draft
    fireEvent.change(meterInputs[0], { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('UC27_ALT_002 [STATE][Happy] edits existing draft, validates required roomCondition on confirm and updates draft', async () => {
    vi.spyOn(rentalContractApi, 'getHandoverTemplate').mockResolvedValue({
      ...baseTemplate,
      draftReport: { ...sampleReport, id: 'draft-1', type: 'MOVE_IN', confirmed: false, roomCondition: '' },
    });
    const updateSpy = vi.spyOn(rentalContractApi, 'updateDraftHandoverReport').mockResolvedValue({
      ...sampleReport,
      id: 'draft-1',
      type: 'MOVE_IN',
      confirmed: true,
    });
    const onSuccess = vi.fn();

    render(
      <MoveInHandoverModal
        isOpen
        contract={baseContract}
        onClose={vi.fn()}
        onSuccess={onSuccess}
      />
    );

    await screen.findByText('BẢN NHÁP');
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận bàn giao' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý xác nhận' }));
    await screen.findByText(/Vui lòng nhập mô tả hiện trạng phòng/);
    expect(updateSpy).not.toHaveBeenCalled();

    const textarea = document.querySelector('textarea')!;
    fireEvent.change(textarea, { target: { value: 'Phòng nguyên vẹn, sơn mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận bàn giao' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý xác nhận' }));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('UC27_ALT_003 [STATE][Negative] renders confirmed readonly move-in report and handles 401/API errors', async () => {
    vi.spyOn(rentalContractApi, 'getHandoverTemplate').mockResolvedValueOnce({
      ...baseTemplate,
      confirmedReport: { ...sampleReport, type: 'MOVE_IN', confirmed: true },
    });

    const { rerender } = render(
      <MoveInHandoverModal isOpen contract={baseContract} onClose={vi.fn()} onSuccess={vi.fn()} />
    );
    await screen.findByText('ĐÃ XÁC NHẬN KHÓA');
    expect(screen.getByRole('button', { name: /Xuất biên bản/ })).toBeTruthy();

    // 401 error on template load triggers onSessionExpired
    const onSessionExpired = vi.fn();
    vi.spyOn(rentalContractApi, 'getHandoverTemplate').mockRejectedValueOnce(new RentalContractApiError(401, 'Expired'));
    rerender(<MoveInHandoverModal isOpen={false} contract={baseContract} onClose={vi.fn()} onSuccess={vi.fn()} onSessionExpired={onSessionExpired} />);
    rerender(<MoveInHandoverModal isOpen contract={baseContract} onClose={vi.fn()} onSuccess={vi.fn()} onSessionExpired={onSessionExpired} />);
    await waitFor(() => expect(onSessionExpired).toHaveBeenCalledTimes(1));
  });
});

describe('MoveOutHandoverModal (UC31 / UC35)', () => {
  it('UC31_VAL_001 [BVA][Negative] rejects final meter reading below initialIndex then confirms and navigates to terminate', async () => {
    vi.spyOn(rentalContractApi, 'getHandoverTemplate').mockResolvedValue(baseTemplate);
    const createSpy = vi.spyOn(rentalContractApi, 'createHandoverReport').mockResolvedValue(sampleReport);
    const onSuccess = vi.fn();
    const onClose = vi.fn();
    const onProceedToTerminate = vi.fn();

    render(
      <MoveOutHandoverModal
        isOpen
        contract={baseContract}
        onClose={onClose}
        onSuccess={onSuccess}
        onProceedToTerminate={onProceedToTerminate}
      />
    );

    await screen.findByText('Máy lạnh Daikin');
    const textarea = document.querySelector('textarea')!;
    fireEvent.change(textarea, { target: { value: 'Kiểm tra cuối kỳ' } });

    const meters = screen.getAllByRole('spinbutton');
    // BVA: 99 < initialIndex 100
    fireEvent.change(meters[0], { target: { value: '99' } });
    fireEvent.change(meters[1], { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận bàn giao/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý xác nhận khóa' }));
    await screen.findByText(/Chỉ số chốt không được nhỏ hơn chỉ số ban đầu/);
    expect(createSpy).not.toHaveBeenCalled();

    // Valid readings -> confirm -> success dialog -> proceed to UC31 terminate
    fireEvent.change(meters[0], { target: { value: '180' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận bàn giao/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý xác nhận khóa' }));

    await screen.findByText('Xác nhận bàn giao trả phòng thành công!');
    expect(onSuccess).toHaveBeenCalledWith(sampleReport);
    fireEvent.click(screen.getByRole('button', { name: /Chuyển sang Thanh lý hợp đồng thuê/ }));
    expect(onProceedToTerminate).toHaveBeenCalledWith(baseContract, 'Tủ lạnh: Vỡ ngăn đá');
  });

  it('UC31_ALT_001 [STATE][Happy] renders draft and confirmed move-out states and handles API error', async () => {
    vi.spyOn(rentalContractApi, 'getHandoverTemplate').mockResolvedValueOnce({
      ...baseTemplate,
      confirmedReport: sampleReport,
    });

    const { rerender } = render(
      <MoveOutHandoverModal isOpen contract={baseContract} onClose={vi.fn()} onSuccess={vi.fn()} />
    );
    await screen.findByText('Tủ lạnh');

    // Draft with API 409 error on save
    vi.spyOn(rentalContractApi, 'getHandoverTemplate').mockResolvedValueOnce({
      ...baseTemplate,
      draftReport: { ...sampleReport, id: 'd-out', confirmed: false },
    });
    vi.spyOn(rentalContractApi, 'updateDraftHandoverReport').mockRejectedValueOnce(
      new RentalContractApiError(409, 'Biên bản đã bị khóa')
    );
    rerender(<MoveOutHandoverModal isOpen={false} contract={baseContract} onClose={vi.fn()} onSuccess={vi.fn()} />);
    rerender(<MoveOutHandoverModal isOpen contract={baseContract} onClose={vi.fn()} onSuccess={vi.fn()} />);
    await screen.findByText('Máy lạnh Daikin');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await screen.findByText('Biên bản đã bị khóa');
  });
});

describe('ExtendRentalContractModal (UC27 / UC29)', () => {
  it('UC27_ALT_004 [BVA][Happy] validates end date boundary, quick-adds months, submits extension and handles errors', async () => {
    const extendSpy = vi
      .spyOn(rentalContractApi, 'extendRentalContract')
      .mockRejectedValueOnce(new RentalContractApiError(409, 'Hợp đồng không hợp lệ', { reason: 'Thiếu chi tiết' }))
      .mockResolvedValueOnce({ ...baseContract, endDate: '2027-12-31' });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <ExtendRentalContractModal
        isOpen
        contract={baseContract}
        onClose={onClose}
        onSuccess={onSuccess}
        onSessionExpired={vi.fn()}
      />
    );

    const dateInput = document.querySelector<HTMLInputElement>('input[type="date"]')!;
    await waitFor(() => expect(dateInput.value).toBe('2027-07-01'));

    // BVA: newEndDate == current endDate -> rejected
    fireEvent.change(dateInput, { target: { value: '2026-12-31' } });
    fireEvent.submit(document.querySelector('form')!);
    expect(screen.getByText(/Ngày kết thúc mới phải sau ngày kết thúc hiện tại/)).toBeTruthy();
    expect(screen.getByText(/Vui lòng nhập lý do gia hạn hợp đồng/)).toBeTruthy();

    // Quick add +12 tháng
    fireEvent.click(screen.getByRole('button', { name: /\+12 tháng/ }));
    expect(dateInput.value).toBe('2027-12-31');
    const textarea = document.querySelector('textarea')!;
    fireEvent.change(textarea, { target: { value: 'Khách thuê tiếp 1 năm' } });

    // First submit returns 409
    fireEvent.submit(document.querySelector('form')!);
    await screen.findByText('Hợp đồng không hợp lệ');
    expect(onSuccess).not.toHaveBeenCalled();

    // Second submit succeeds
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(extendSpy).toHaveBeenCalledTimes(2));
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
