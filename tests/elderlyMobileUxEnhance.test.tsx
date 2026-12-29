import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';
import {
  TEXT_SIZE_STORAGE_KEY,
  useTextSizePreference,
} from '../src/hooks/useTextSizePreference';
import { QuickSetupWizardModal } from '../src/components/properties/QuickSetupWizardModal';
import { buildRoomSpecs } from '../src/components/properties/quickSetupUtils';
import {
  HostOnboardingGuide,
  ONBOARDING_COLLAPSED_KEY,
} from '../src/components/dashboard/HostOnboardingGuide';
import { PlainLanguageHint } from '../src/components/common/PlainLanguageHint';
import { ActionFeedbackToast } from '../src/components/common/ActionFeedbackToast';
import { ConfirmDangerDialog } from '../src/components/common/ConfirmDangerDialog';
import * as propertiesApi from '../src/services/propertiesApi';

vi.mock('../src/services/propertiesApi', async () => {
  const actual = await vi.importActual<typeof propertiesApi>('../src/services/propertiesApi');
  return {
    ...actual,
    getActiveAreas: vi.fn(),
    createArea: vi.fn(),
    createBuilding: vi.fn(),
    createFloor: vi.fn(),
    createRoom: vi.fn(),
  };
});

describe('Elderly & Small-Landlord Mobile UX Enhancements', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
    vi.clearAllMocks();
  });

  describe('useTextSizePreference', () => {
    it('toggles large text mode, updates document dataset, and persists to localStorage', () => {
      const { result } = renderHook(() => useTextSizePreference());
      expect(result.current.isLargeText).toBe(false);
      expect(document.documentElement.dataset.textSize).toBeUndefined();

      act(() => {
        result.current.toggleTextSize();
      });

      expect(result.current.isLargeText).toBe(true);
      expect(document.documentElement.dataset.textSize).toBe('large');
      expect(window.localStorage.getItem(TEXT_SIZE_STORAGE_KEY)).toBe('large');

      act(() => {
        result.current.toggleTextSize();
      });

      expect(result.current.isLargeText).toBe(false);
      expect(document.documentElement.dataset.textSize).toBeUndefined();
      expect(window.localStorage.getItem(TEXT_SIZE_STORAGE_KEY)).toBe('normal');
    });
  });

  describe('buildRoomSpecs & QuickSetupWizardModal', () => {
    it('generates zero-padded codes when count >= 10', () => {
      const specs = buildRoomSpecs('p', 12);
      expect(specs).toHaveLength(12);
      expect(specs[0]).toEqual({ code: 'P01', name: 'Phòng P01' });
      expect(specs[11]).toEqual({ code: 'P12', name: 'Phòng P12' });
    });

    it('creates default area, building, floor, and rooms in one step', async () => {
      vi.mocked(propertiesApi.getActiveAreas).mockResolvedValue([]);
      vi.mocked(propertiesApi.createArea).mockResolvedValue({
        id: 'area-1', name: 'Khu vực chính', description: null, active: true, createdAt: '', updatedAt: '',
      });
      vi.mocked(propertiesApi.createBuilding).mockResolvedValue({
        id: 'b-1', areaId: 'area-1', areaName: 'Khu vực chính', name: 'Nhà trọ Cô Hai', address: '123 Lê Lợi', active: true, createdAt: '', updatedAt: '',
      });
      vi.mocked(propertiesApi.createFloor).mockResolvedValue({
        id: 'f-1', buildingId: 'b-1', name: 'Tầng trệt', level: 1, roomCount: 0, version: 1, createdAt: '', updatedAt: '',
      });
      vi.mocked(propertiesApi.createRoom).mockResolvedValue({
        id: 'r-1', buildingId: 'b-1', floorId: 'f-1', code: 'P1', name: 'Phòng P1', area: 20, defaultRent: 2500000, defaultDeposit: 2500000, maintenance: false, status: 'VACANT',
      });

      const onCompleted = vi.fn();
      const onClose = vi.fn();
      render(
        <QuickSetupWizardModal
          open
          onClose={onClose}
          onCompleted={onCompleted}
          onSessionExpired={vi.fn()}
        />,
      );

      fireEvent.change(screen.getByLabelText(/Tên dãy trọ/i), { target: { value: 'Nhà trọ Cô Hai' } });
      fireEvent.change(screen.getByLabelText(/Địa chỉ/i), { target: { value: '123 Lê Lợi' } });
      fireEvent.change(screen.getByLabelText(/Số lượng phòng/i), { target: { value: '3' } });

      fireEvent.click(screen.getByRole('button', { name: /Tạo ngay 3 phòng/i }));

      await waitFor(() => {
        expect(screen.getByText(/Đã tạo xong 3 phòng!/i)).toBeTruthy();
      });

      expect(propertiesApi.createArea).toHaveBeenCalledTimes(1);
      expect(propertiesApi.createBuilding).toHaveBeenCalledWith({
        areaId: 'area-1',
        name: 'Nhà trọ Cô Hai',
        address: '123 Lê Lợi',
      });
      expect(propertiesApi.createFloor).toHaveBeenCalledWith('b-1', { name: 'Tầng trệt', level: 1 });
      expect(propertiesApi.createRoom).toHaveBeenCalledTimes(3);

      fireEvent.click(screen.getByRole('button', { name: /Xem danh sách phòng ngay/i }));
      expect(onCompleted).toHaveBeenCalledWith({
        buildingId: 'b-1',
        buildingName: 'Nhà trọ Cô Hai',
        createdCount: 3,
      });
    });

    it('retries only failed rooms on partial failure without duplicating created rooms', async () => {
      vi.mocked(propertiesApi.getActiveAreas).mockResolvedValue([
        { id: 'area-existing', name: 'Khu A', description: null, active: true, createdAt: '', updatedAt: '' },
      ]);
      vi.mocked(propertiesApi.createBuilding).mockResolvedValue({
        id: 'b-2', areaId: 'area-existing', areaName: 'Khu A', name: 'Dãy Trệt', address: '45 Nguyễn Huệ', active: true, createdAt: '', updatedAt: '',
      });
      vi.mocked(propertiesApi.createFloor).mockResolvedValue({
        id: 'f-2', buildingId: 'b-2', name: 'Tầng trệt', level: 1, roomCount: 0, version: 1, createdAt: '', updatedAt: '',
      });

      vi.mocked(propertiesApi.createRoom)
        .mockResolvedValueOnce({ id: 'r1', buildingId: 'b-2', floorId: 'f-2', code: 'P1', name: 'Phòng P1', area: 20, defaultRent: 2500000, defaultDeposit: 2500000, maintenance: false, status: 'VACANT' })
        .mockRejectedValueOnce(new Error('Network glitch'))
        .mockResolvedValueOnce({ id: 'r3', buildingId: 'b-2', floorId: 'f-2', code: 'P3', name: 'Phòng P3', area: 20, defaultRent: 2500000, defaultDeposit: 2500000, maintenance: false, status: 'VACANT' })
        .mockResolvedValueOnce({ id: 'r2', buildingId: 'b-2', floorId: 'f-2', code: 'P2', name: 'Phòng P2', area: 20, defaultRent: 2500000, defaultDeposit: 2500000, maintenance: false, status: 'VACANT' });

      render(
        <QuickSetupWizardModal
          open
          onClose={vi.fn()}
          onCompleted={vi.fn()}
          onSessionExpired={vi.fn()}
        />,
      );

      fireEvent.change(screen.getByLabelText(/Tên dãy trọ/i), { target: { value: 'Dãy Trệt' } });
      fireEvent.change(screen.getByLabelText(/Địa chỉ/i), { target: { value: '45 Nguyễn Huệ' } });
      fireEvent.change(screen.getByLabelText(/Số lượng phòng/i), { target: { value: '3' } });

      fireEvent.click(screen.getByRole('button', { name: /Tạo ngay 3 phòng/i }));

      await waitFor(() => {
        expect(screen.getByText(/Đã tạo được 2\/3 phòng/i)).toBeTruthy();
      });
      expect(propertiesApi.createArea).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Thử lại 1 phòng chưa tạo/i }));

      await waitFor(() => {
        expect(screen.getByText(/Đã tạo xong 3 phòng!/i)).toBeTruthy();
      });
      expect(propertiesApi.createRoom).toHaveBeenCalledTimes(4);
    });

    it('asks for confirmation before discarding unsaved form input', () => {
      const onClose = vi.fn();
      render(
        <QuickSetupWizardModal
          open
          onClose={onClose}
          onCompleted={vi.fn()}
          onSessionExpired={vi.fn()}
        />,
      );

      fireEvent.change(screen.getByLabelText(/Tên dãy trọ/i), { target: { value: 'Nhà trọ đang nhập' } });
      fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));

      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole('alertdialog')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /Đóng và bỏ thông tin vừa gõ/i }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('HostOnboardingGuide', () => {
    it('renders 4 steps, routes actions, and toggles collapse state', () => {
      const onQuickSetupRooms = vi.fn();
      const onNavigate = vi.fn();

      render(
        <HostOnboardingGuide
          hasRooms={false}
          hasOccupiedRooms={false}
          onQuickSetupRooms={onQuickSetupRooms}
          onNavigate={onNavigate}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Tạo nhanh dãy phòng/i }));
      expect(onQuickSetupRooms).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: /Mở Quản lý hợp đồng/i }));
      expect(onNavigate).toHaveBeenCalledWith('/rental-contracts');

      fireEvent.click(screen.getByRole('button', { name: /Thu gọn hướng dẫn/i }));
      expect(window.localStorage.getItem(ONBOARDING_COLLAPSED_KEY)).toBe('true');
      expect(screen.queryByText('Tạo danh sách phòng trọ')).toBeNull();
    });
  });

  describe('PlainLanguageHint, ActionFeedbackToast & ConfirmDangerDialog', () => {
    it('expands plain-language finance definitions on click', () => {
      render(
        <PlainLanguageHint
          buttonLabel="Giải thích"
          terms={[{ term: 'Dòng tiền ròng', meaning: 'Thu trừ chi.' }]}
        />,
      );

      expect(screen.queryByText(/Thu trừ chi/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Giải thích/i }));
      expect(screen.getByText(/Thu trừ chi/)).toBeTruthy();
    });

    it('invokes toast action and dismisses', () => {
      const onAction = vi.fn();
      const onDismiss = vi.fn();
      render(
        <ActionFeedbackToast
          notice={{ id: 1, kind: 'success', message: 'Đã lưu xong', actionLabel: 'Xem ngay', onAction }}
          onDismiss={onDismiss}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Xem ngay' }));
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('handles confirm and Escape cancel in ConfirmDangerDialog', () => {
      const onConfirm = vi.fn();
      const onCancel = vi.fn();
      render(
        <ConfirmDangerDialog
          open
          title="Xác nhận xóa?"
          message="Hành động này sẽ ẩn mục đã chọn."
          reassurance="Lịch sử hóa đơn vẫn được giữ nguyên."
          onConfirm={onConfirm}
          onCancel={onCancel}
        />,
      );

      expect(screen.getByText(/Lịch sử hóa đơn vẫn được giữ nguyên/)).toBeTruthy();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onCancel).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });
});
