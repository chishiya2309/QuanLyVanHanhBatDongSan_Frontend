import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { RoomModal } from '../src/components/properties/RoomModal';
import type { Floor } from '../src/types/properties';

const FLOORS: Floor[] = [
  {
    id: 'floor-1',
    buildingId: 'building-1',
    name: 'Tầng 1',
    level: 1,
    roomCount: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'floor-2',
    buildingId: 'building-1',
    name: 'Tầng 2',
    level: 2,
    roomCount: 0,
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
      floorId: 'floor-2',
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
        roomCount: 0,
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
});
