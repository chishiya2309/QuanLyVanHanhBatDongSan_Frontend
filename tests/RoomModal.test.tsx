import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { RoomModal } from '../src/components/properties/RoomModal';
import type { Floor, RoomDetail } from '../src/types/properties';

const FLOORS: Floor[] = [
  {
    id: 'floor-1',
    buildingId: 'building-1',
    name: 'Tầng 1',
    level: 1,
    version: 0, roomCount: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'floor-2',
    buildingId: 'building-1',
    name: 'Tầng 2',
    level: 2,
    version: 0, roomCount: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute('open');
    };
  }
});

describe('RoomModal', () => {
  function draft() {
    const props = { isOpen: true, buildingId: 'building-1', floors: FLOORS, roomDetail: null,
      isPending: false, error: null, fieldErrors: {}, onClose: vi.fn(), onSubmit: vi.fn(), onOpenAddFloor: vi.fn() };
    const view = render(<RoomModal {...props} />);
    fireEvent.change(screen.getByLabelText(/Mã phòng/), { target: { value: 'P107' } });
    fireEvent.change(screen.getByLabelText(/Tên phòng/), { target: { value: 'Phòng 107' } });
    return { props, view, save: screen.getByRole('button', { name: 'Khai báo phòng' }) };
  }

  it.each(['Giá thuê', 'Tiền cọc'])('UC13_VAL_005 validates %s before converting to a number', label => {
    const { props, save } = draft();
    const input = screen.getByLabelText(new RegExp(label)) as HTMLInputElement;
    for (const value of ['1000000000000', '999999999999999999']) {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(save);
      expect(input.value.replaceAll('.', '')).toBe(value);
      expect(document.activeElement).toBe(input);
      expect(screen.getByRole('alert').textContent).toBe(label + ' vượt quá giới hạn cho phép. Vui lòng nhập tối đa 999.999.999.999 đồng.');
      expect(props.onSubmit).not.toHaveBeenCalled();
    }
    fireEvent.change(input, { target: { value: '999999999999' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      [label === 'Giá thuê' ? 'defaultRent' : 'defaultDeposit']: 999999999999,
    }));
  });

  it('UC13_VAL_005 formats and saves large prices', () => {
    const { props, save } = draft();
    fireEvent.change(screen.getByLabelText(/Giá thuê/), {target: {value:'150000000'}});
    fireEvent.change(screen.getByLabelText(/Tiền cọc/), {target: {value:'450000000'}});
    expect(screen.getByDisplayValue('150.000.000')).toBeTruthy();
    expect(screen.getByDisplayValue('450.000.000')).toBeTruthy();
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ defaultRent: 150000000, defaultDeposit: 450000000 }));
  });

  it.each([
    ['999999999', 'Diện tích vượt quá giới hạn cho phép. Vui lòng nhập tối đa 99.999.999,99 m².'],
    ['0', 'Diện tích phải lớn hơn 0.'],
    ['-15', 'Diện tích không được là số âm.'],
    ['hai mươi', 'Diện tích phải là số hợp lệ, ví dụ 28 hoặc 28,5.'],
    ['@#$%', 'Diện tích phải là số hợp lệ, ví dụ 28 hoặc 28,5.'],
    ['', 'Vui lòng nhập diện tích phòng.'],
    ['0.001', 'Diện tích chỉ được có tối đa 2 chữ số sau dấu thập phân.'],
  ])('UC13_VAL_001 rejects "%s" and keeps the draft', (value, message) => {
    const { props, save } = draft();
    const area = screen.getByLabelText(/Diện tích phòng/);
    fireEvent.change(area, { target: { value } });
    fireEvent.click(save);
    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(document.activeElement).toBe(area);
    fireEvent.change(area, { target: { value: '22,5' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ area: 22.5, code: 'P107' }));
  });

  it.each(['18.5', '24.75', '0.01', '99999999.99'])('UC13_VAL_002 preserves %s m²', value => {
    const { props, save } = draft();
    fireEvent.change(screen.getByLabelText(/Diện tích phòng/), { target: { value } });
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ area: Number(value) }));
  });

  it('UC13_EXC_018 keeps a renamed floor and requires confirmation after a level change', () => {
    const { props, save, view } = draft();
    const renamed = { ...FLOORS[0], name: 'Tầng mới', version: 1 };
    view.rerender(<RoomModal {...props} floors={[renamed]} />);
    expect(screen.getByRole('status').textContent).toContain('đã đổi tên');
    view.rerender(<RoomModal {...props} floors={[{ ...renamed, level: 3, version: 2 }]} />);
    fireEvent.click(save);
    expect(props.onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Xác nhận tầng hiện tại'));
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ code: 'P107', expectedFloorLevel: 3 }));
  });

  it('pre-selects defaultFloorId when opened from a specific floor', () => {
    render(
      <RoomModal
        isOpen
        buildingId="building-1"
        buildingName="Chung cư mini Bình An"
        floors={FLOORS}
        defaultFloorId="floor-2"
        roomDetail={null}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
      />
    );

    const floorSelect = screen.getByLabelText('Tầng trực thuộc (*)') as HTMLSelectElement;
    expect(floorSelect.value).toBe('floor-2');
  });

  it('defaults to the first floor when defaultFloorId is omitted', () => {
    render(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={FLOORS}
        roomDetail={null}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
      />
    );

    const floorSelect = screen.getByLabelText('Tầng trực thuộc (*)') as HTMLSelectElement;
    expect(floorSelect.value).toBe('floor-1');
  });

  it('submits the pre-selected floorId and numeric currency values', () => {
    const onSubmit = vi.fn();
    render(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={FLOORS}
        defaultFloorId="floor-2"
        roomDetail={null}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={onSubmit}
        onOpenAddFloor={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Mã phòng/), { target: { value: 'P201' } });
    fireEvent.change(screen.getByLabelText(/Tên phòng/), { target: { value: 'Phòng 201' } });
    fireEvent.click(screen.getByRole('button', { name: 'Khai báo phòng' }));

    expect(onSubmit).toHaveBeenCalledWith({
      floorId: 'floor-2', expectedFloorLevel: 2,
      code: 'P201',
      name: 'Phòng 201',
      area: 28,
      defaultRent: 4500000,
      defaultDeposit: 4500000,
    });
  });

  it('auto-selects a newly created floor without wiping already-typed room fields', () => {
    const { rerender } = render(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={FLOORS}
        roomDetail={null}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
      />
    );

    const codeInput = screen.getByLabelText(/Mã phòng/) as HTMLInputElement;
    const nameInput = screen.getByLabelText(/Tên phòng/) as HTMLInputElement;
    fireEvent.change(codeInput, { target: { value: 'P301' } });
    fireEvent.change(nameInput, { target: { value: 'Phòng 301' } });

    const updatedFloors: Floor[] = [
      ...FLOORS,
      {
        id: 'floor-3',
        buildingId: 'building-1',
        name: 'Tầng 3',
        level: 3,
        version: 0, roomCount: 0,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    rerender(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={updatedFloors}
        defaultFloorId="floor-3"
        roomDetail={null}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
      />
    );

    const floorSelect = screen.getByLabelText('Tầng trực thuộc (*)') as HTMLSelectElement;
    expect(floorSelect.value).toBe('floor-3');
    expect((screen.getByLabelText(/Mã phòng/) as HTMLInputElement).value).toBe('P301');
    expect((screen.getByLabelText(/Tên phòng/) as HTMLInputElement).value).toBe('Phòng 301');
  });

  it('invokes onOpenEditFloor with selected floor, hides when unselected, and preserves form on rename', () => {
    const onOpenEditFloor = vi.fn();
    const { rerender } = render(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={FLOORS}
        roomDetail={null}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
        onOpenEditFloor={onOpenEditFloor}
      />
    );

    fireEvent.change(screen.getByLabelText(/Mã phòng/), { target: { value: 'P102' } });
    fireEvent.change(screen.getByLabelText(/Tên phòng/), { target: { value: 'Phòng 102' } });

    fireEvent.click(screen.getByRole('button', { name: 'Sửa tầng' }));
    expect(onOpenEditFloor).toHaveBeenCalledWith(FLOORS[0]);

    const renamedFloors: Floor[] = [{ ...FLOORS[0], name: 'Tầng 1 - Khu A' }, FLOORS[1]];
    rerender(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={renamedFloors}
        roomDetail={null}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
        onOpenEditFloor={onOpenEditFloor}
      />
    );

    const floorSelect = screen.getByLabelText('Tầng trực thuộc (*)') as HTMLSelectElement;
    expect(floorSelect.value).toBe('floor-1');
    expect(floorSelect.options[floorSelect.selectedIndex].text).toBe('Tầng 1 - Khu A (Cấp 1)');
    expect((screen.getByLabelText(/Mã phòng/) as HTMLInputElement).value).toBe('P102');
    expect((screen.getByLabelText(/Tên phòng/) as HTMLInputElement).value).toBe('Phòng 102');

    fireEvent.change(floorSelect, { target: { value: '' } });
    expect(screen.queryByRole('button', { name: 'Sửa tầng' })).toBeNull();
  });

  it('shows disabled floor selector and enabled Sửa tầng in Edit Room mode while preserving unsaved edits (UC13_ALT_007)', () => {
    const onOpenEditFloor = vi.fn();
    const floor3: Floor = {
      id: 'floor-3',
      buildingId: 'building-1',
      name: 'Tầng 3',
      level: 3,
      version: 0, roomCount: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const roomDetail: RoomDetail = {
      id: 'room-301',
      buildingId: 'building-1',
      buildingName: 'Tòa nhà A',
      areaId: 'area-1',
      areaName: 'Khu phức hợp HCMUTE',
      floorId: 'floor-3',
      floorName: 'Tầng 3',
      floorLevel: 3,
      code: 'P301',
      name: 'Phòng 301',
      area: 28,
      defaultRent: 4500000,
      defaultDeposit: 4500000,
      status: 'VACANT',
      isMaintenance: false,
      canEditBasicInfo: true,
      hasActiveContractOrReservation: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const { rerender } = render(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={[...FLOORS, floor3]}
        roomDetail={roomDetail}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
        onOpenEditFloor={onOpenEditFloor}
      />
    );

    const floorSelect = screen.getByLabelText('Tầng trực thuộc') as HTMLSelectElement;
    expect(floorSelect.disabled).toBe(true);
    expect(floorSelect.value).toBe('floor-3');
    expect(screen.queryByRole('button', { name: '+ Thêm tầng mới' })).toBeNull();

    fireEvent.change(screen.getByLabelText(/Tên phòng/), { target: { value: 'Phòng 301 Đã Nâng Cấp' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sửa tầng' }));
    expect(onOpenEditFloor).toHaveBeenCalledWith(floor3);

    const renamedFloor3: Floor = { ...floor3, name: 'Tầng 3 - Mới' };
    rerender(
      <RoomModal
        isOpen
        buildingId="building-1"
        floors={[...FLOORS, renamedFloor3]}
        roomDetail={{ ...roomDetail, floorName: 'Tầng 3 - Mới' }}
        isPending={false}
        error={null}
        fieldErrors={{}}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        onOpenAddFloor={vi.fn()}
        onOpenEditFloor={onOpenEditFloor}
      />
    );

    const updatedSelect = screen.getByLabelText('Tầng trực thuộc') as HTMLSelectElement;
    expect(updatedSelect.options[updatedSelect.selectedIndex].text).toBe('Tầng 3 - Mới (Cấp 3)');
    expect((screen.getByLabelText(/Tên phòng/) as HTMLInputElement).value).toBe('Phòng 301 Đã Nâng Cấp');
  });
});
