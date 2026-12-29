import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { buildMultiFloorRoomSpecs } from '../src/components/properties/quickSetupUtils';
import { QuickSetupWizardModal } from '../src/components/properties/QuickSetupWizardModal';
import { parseMeterPaste } from '../src/utils/meterPasteParser';
import { MeterPastePanel } from '../src/components/meter/MeterPastePanel';
import { CreateRentalContractModal } from '../src/components/contracts/CreateRentalContractModal';
import * as propertiesApi from '../src/services/propertiesApi';
import * as roomServiceApi from '../src/services/roomServiceApi';
import { rentalContractApi } from '../src/services/rentalContractApi';
import type { MeterItem } from '../src/types/meterReading';

vi.mock('../src/services/propertiesApi', async () => {
  const actual = await vi.importActual<typeof propertiesApi>('../src/services/propertiesApi');
  return {
    ...actual,
    getActiveAreas: vi.fn(),
    createArea: vi.fn(),
    createBuilding: vi.fn(),
    getFloors: vi.fn(),
    createFloor: vi.fn(),
    createRoom: vi.fn(),
  };
});

vi.mock('../src/services/roomServiceApi', async () => {
  const actual = await vi.importActual<typeof roomServiceApi>('../src/services/roomServiceApi');
  return {
    ...actual,
    getRoomServices: vi.fn(),
  };
});

vi.mock('../src/services/rentalContractApi', async () => {
  const actual = await vi.importActual<typeof import('../src/services/rentalContractApi')>('../src/services/rentalContractApi');
  return {
    ...actual,
    rentalContractApi: {
      ...actual.rentalContractApi,
      getAvailableCustomers: vi.fn(),
      getAvailableRooms: vi.fn(),
    },
  };
});

function makeMeterItem(overrides: Partial<MeterItem>): MeterItem {
  return {
    periodId: 'period-1',
    requirementId: 'req-1',
    roomId: 'room-1',
    roomCode: 'P101',
    buildingId: 'b-1',
    buildingName: 'Tòa A',
    roomServiceId: 'rs-1',
    serviceName: 'Điện',
    unit: 'kWh',
    fromDate: '2026-11-01',
    toDate: '2026-12-01',
    cycleStart: '2026-11-01',
    cycleEnd: '2026-12-01',
    startIndex: '100',
    startSource: 'PREVIOUS_READING',
    initialStartAllowed: false,
    endIndex: null,
    consumption: null,
    readingId: null,
    version: '1',
    canCreate: true,
    canUpdate: false,
    blockedReason: null,
    ...overrides,
  };
}

describe('Power-User Batch Operations & Cross-Module Continuity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('buildMultiFloorRoomSpecs & QuickSetupWizardModal (existing building mode)', () => {
    it('builds 3 floors x 12 rooms = 36 rooms with P101..P312 codes', () => {
      const batches = buildMultiFloorRoomSpecs('P', 3, 12);
      expect(batches).toHaveLength(3);
      expect(batches[0].floorName).toBe('Tầng 1');
      expect(batches[0].rooms[0].code).toBe('P101');
      expect(batches[0].rooms[11].code).toBe('P112');
      expect(batches[2].floorName).toBe('Tầng 3');
      expect(batches[2].rooms[11].code).toBe('P312');
      expect(batches.flatMap((b) => b.rooms)).toHaveLength(36);
    });

    it('adds rooms directly into an existing building and floor without creating area or building', async () => {
      vi.mocked(propertiesApi.getFloors).mockResolvedValue([
        { id: 'f-existing', buildingId: 'b-existing', name: 'Tầng 2', level: 2, roomCount: 0, version: 1, createdAt: '', updatedAt: '' },
      ]);
      vi.mocked(propertiesApi.createRoom).mockResolvedValue({
        id: 'r-new', buildingId: 'b-existing', floorId: 'f-existing', code: 'P1', name: 'Phòng P1', area: 20, defaultRent: 2500000, defaultDeposit: 2500000, maintenance: false, status: 'VACANT',
      });

      const onCompleted = vi.fn();
      render(
        <QuickSetupWizardModal
          open
          onClose={vi.fn()}
          onCompleted={onCompleted}
          onSessionExpired={vi.fn()}
          existingBuildings={[
            { id: 'b-existing', areaId: 'a-1', areaName: 'Khu A', name: 'Tòa Nhà A', address: '123 Đường A', active: true, createdAt: '', updatedAt: '' },
          ]}
          defaultBuildingId="b-existing"
        />,
      );

      fireEvent.click(screen.getByRole('tab', { name: /Thêm vào tòa nhà đã có/i }));

      await waitFor(() => {
        expect(propertiesApi.getFloors).toHaveBeenCalledWith('b-existing');
      });

      fireEvent.change(screen.getByLabelText(/Số lượng phòng/i), { target: { value: '2' } });
      fireEvent.click(screen.getByRole('button', { name: /Tạo ngay 2 phòng/i }));

      await waitFor(() => {
        expect(screen.getByText(/Đã tạo xong 2 phòng!/i)).toBeTruthy();
      });

      expect(propertiesApi.createArea).not.toHaveBeenCalled();
      expect(propertiesApi.createBuilding).not.toHaveBeenCalled();
      expect(propertiesApi.createFloor).not.toHaveBeenCalled();
      expect(propertiesApi.createRoom).toHaveBeenCalledTimes(2);
    });
  });

  describe('parseMeterPaste & MeterPastePanel', () => {
    it('parses TSV/CSV rows, skips header, normalizes comma decimals, and matches service column', () => {
      const items = [
        makeMeterItem({ requirementId: 'r-101-e', roomCode: 'P101', serviceName: 'Điện' }),
        makeMeterItem({ requirementId: 'r-101-w', roomCode: 'P101', serviceName: 'Nước' }),
        makeMeterItem({ requirementId: 'r-102-e', roomCode: 'P102', serviceName: 'Điện' }),
      ];

      const pasted = [
        'Mã phòng\tDịch vụ\tChỉ số cuối',
        'p101\tNước\t45,5',
        'P102\t1280',
        'P999\t500',
      ].join('\n');

      const result = parseMeterPaste(pasted, items);
      expect(result.matched).toHaveLength(2);
      expect(result.matched[0]).toEqual({ item: items[1], endIndex: '45.5' });
      expect(result.matched[1]).toEqual({ item: items[2], endIndex: '1280' });
      expect(result.unmatchedLines).toEqual(['P999\t500']);
    });

    it('applies pasted values via MeterPastePanel', () => {
      const item = makeMeterItem({ requirementId: 'r-101', roomCode: 'P101' });
      const onApply = vi.fn();

      render(<MeterPastePanel items={[item]} disabled={false} onApply={onApply} />);

      fireEvent.change(screen.getByLabelText(/Dán bảng chỉ số/i), {
        target: { value: 'P101\t1350' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Điền 1 dòng vào bảng/i }));
      expect(onApply).toHaveBeenCalledWith([{ item, endIndex: '1350' }]);
    });
  });

  describe('CreateRentalContractModal inline room services check', () => {
    it('shows warning when selected room has no enabled services and allows reloading', async () => {
      const roomUuid = '11111111-1111-4111-8111-111111111111';
      vi.mocked(rentalContractApi.getAvailableCustomers).mockResolvedValue([]);
      vi.mocked(rentalContractApi.getAvailableRooms).mockResolvedValue([
        {
          id: roomUuid,
          code: 'P101',
          name: 'Phòng P101',
          buildingId: 'b-1',
          buildingName: 'Tòa A',
          floorId: 'f-1',
          floorLevel: 1,
          area: 25,
          defaultRent: 3000000,
          defaultDeposit: 3000000,
          status: 'VACANT',
        },
      ]);

      vi.mocked(roomServiceApi.getRoomServices)
        .mockResolvedValueOnce({
          roomId: roomUuid,
          roomCode: 'P101',
          roomName: 'Phòng P101',
          buildingId: 'b-1',
          buildingName: 'Tòa A',
          services: [],
        })
        .mockResolvedValueOnce({
          roomId: roomUuid,
          roomCode: 'P101',
          roomName: 'Phòng P101',
          buildingId: 'b-1',
          buildingName: 'Tòa A',
          services: [
            {
              configurationId: 'cfg-1',
              serviceId: 'svc-1',
              name: 'Điện sinh hoạt',
              unit: 'kWh',
              method: 'METERED',
              unitPrice: '3500',
              priceSource: 'ROOM',
              serviceSource: 'ROOM_PRIVATE',
              enabled: true,
              roomPrice: '3500',
              buildingPrice: null,
              catalogPrice: '3500',
              inheritedPrice: '3500',
              appliedAt: '',
              effectiveFrom: '',
              version: '1',
            },
          ],
        });

      render(
        <CreateRentalContractModal
          isOpen
          initialRoomId={roomUuid}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText(/Phòng này chưa gắn dịch vụ/i)).toBeTruthy();
      });

      fireEvent.click(screen.getByRole('button', { name: /Tải lại dịch vụ/i }));

      await waitFor(() => {
        expect(screen.getByText('Điện sinh hoạt')).toBeTruthy();
      });
    });
  });
});
