import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FloorModal } from '../src/components/properties/FloorModal';
import { AreaModal, BuildingModal, ChangeBuildingAreaModal } from '../src/components/properties/PropertiesModals';
import { PropertiesPage } from '../src/components/properties/PropertiesPage';
import * as api from '../src/services/propertiesApi';
import { RoomDetailDrawer } from '../src/components/properties/RoomDetailDrawer';
import { RoomModal } from '../src/components/properties/RoomModal';
import { RoomsPage } from '../src/components/properties/RoomsPage';
import type { Area, Building, Floor, RoomDetail } from '../src/types/properties';
import { deferred, failure, ok } from './apiMock';

const area: Area = { id: 'a1', name: 'Khu A', description: null, active: true, createdAt: '', updatedAt: '' };
const building: Building = { id: 'b1', areaId: area.id, areaName: area.name, name: 'Tòa A', address: 'Địa chỉ A', active: true, createdAt: '', updatedAt: '' };
const floor: Floor = { id: 'f1', buildingId: building.id, name: 'Tầng trệt', level: 0, version: 0, roomCount: 1, createdAt: '', updatedAt: '' };
const room: RoomDetail = { id: 'r1', buildingId: building.id, floorId: floor.id, code: 'P101', name: 'Phòng A', area: 28, defaultRent: 0, defaultDeposit: 0, maintenance: false, status: 'VACANT', canEditBasicInfo: true, hasActiveContractOrReservation: false };
const formProps = () => ({ isOpen: true, isPending: false, error: null, fieldErrors: {}, onClose: vi.fn(), onSubmit: vi.fn() });
const value = (label: string | RegExp) => (screen.getByLabelText(label) as HTMLInputElement).value;
const change = (label: string | RegExp, next: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: next } });

describe('UC10–UC12 · quản lý khu vực và tòa nhà', () => {
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  async function open(tab: 'areas' | 'buildings', active = true) {
    const areas = [{ ...area, active }, { ...area, id: 'a2', name: 'Khu B' }];
    vi.spyOn(api, 'getAreas').mockResolvedValue(areas.slice(0, 1));
    vi.spyOn(api, 'getActiveAreas').mockResolvedValue(areas.filter(a => a.active));
    vi.spyOn(api, 'getBuildings').mockResolvedValue([{ ...building, active }]);
    const props = { onNavigate: vi.fn(), onNavigateRooms: vi.fn(), onSessionExpired: vi.fn() };
    render(<PropertiesPage route={{ tab }} {...props} />);
    await screen.findByRole('button', { name: 'Sửa' });
    return props;
  }

  it('giữ bản nháp khu vực bị trùng và tải lại sau khi sửa tên', async () => {
    const create = vi.spyOn(api, 'createArea')
      .mockRejectedValueOnce(new api.PropertyApiError(409, 'Khu vực bị trùng'))
      .mockResolvedValue(area);
    await open('areas');
    click('+ Thêm khu vực mới');
    change('Tên khu vực (*)', 'Khu A');
    click('Thêm khu vực');
    await screen.findByText('Khu vực bị trùng');
    expect(value('Tên khu vực (*)')).toBe('Khu A');
    change('Tên khu vực (*)', ' Khu B ');
    click('Thêm khu vực');
    await screen.findByText('Thêm khu vực thành công');
    expect(create).toHaveBeenLastCalledWith({ name: 'Khu B', description: null });
    expect(api.getAreas).toHaveBeenCalledTimes(2);
  });

  it('cập nhật đúng khu vực và chuyển đến đăng nhập khi phiên hết hạn', async () => {
    const update = vi.spyOn(api, 'updateArea').mockResolvedValue(area);
    const props = await open('areas');
    click('Sửa');
    change('Tên khu vực (*)', 'Khu C');
    click('Lưu thay đổi');
    await screen.findByText('Cập nhật khu vực thành công');
    expect(update).toHaveBeenCalledWith(area.id, { name: 'Khu C', description: null });
    update.mockRejectedValueOnce(new api.PropertyApiError(401, 'Hết phiên'));
    click('Sửa');
    click('Lưu thay đổi');
    await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalledTimes(1));
  });

  it('tạo tòa nhà, mở sơ đồ phòng và chuyển sang khu vực khác', async () => {
    const create = vi.spyOn(api, 'createBuilding').mockResolvedValue(building);
    const move = vi.spyOn(api, 'changeBuildingArea').mockResolvedValue({ ...building, areaId: 'a2' });
    const props = await open('buildings');
    click('Sơ đồ phòng');
    expect(props.onNavigateRooms).toHaveBeenCalledWith(building.id);
    click('+ Tạo tòa nhà mới');
    change('Tên tòa nhà (*)', 'Tòa mới');
    change('Địa chỉ tòa nhà (*)', '123 Đường A');
    change('Khu vực trực thuộc (*)', area.id);
    click('Tạo tòa nhà');
    await screen.findByText('Tạo tòa nhà thành công');
    expect(create).toHaveBeenCalledWith({ name: 'Tòa mới', address: '123 Đường A', areaId: area.id });
    click('Đổi KV');
    change('Khu vực chuyển đến (*)', 'a2');
    click('Xác nhận chuyển khu vực');
    await screen.findByText('Chuyển khu vực trực thuộc thành công');
    expect(move).toHaveBeenCalledWith(building.id, { targetAreaId: 'a2' });
  });

  it('xử lý lỗi khi sửa tòa nhà mà không làm mất địa chỉ', async () => {
    const update = vi.spyOn(api, 'updateBuilding')
      .mockRejectedValueOnce(new api.PropertyApiError(409, 'Tên đã dùng')).mockResolvedValue(building);
    await open('buildings');
    click('Sửa');
    change('Địa chỉ tòa nhà (*)', 'Địa chỉ mới');
    click('Lưu thay đổi');
    await screen.findByText('Tên đã dùng');
    expect(value('Địa chỉ tòa nhà (*)')).toBe('Địa chỉ mới');
    change('Tên tòa nhà (*)', 'Tòa B');
    click('Lưu thay đổi');
    await screen.findByText('Cập nhật thông tin tòa nhà thành công');
    expect(update).toHaveBeenLastCalledWith(building.id, { name: 'Tòa B', address: 'Địa chỉ mới' });
  });

  it.each(['areas', 'buildings'] as const)('chỉ ngừng hoạt động %s sau xác nhận', async tab => {
    const isArea = tab === 'areas';
    const stop = vi.spyOn(api, isArea ? 'deactivateArea' : 'deactivateBuilding')
      .mockRejectedValueOnce(new Error('Đang sử dụng')).mockResolvedValue(undefined);
    await open(tab);
    click('Ngừng HĐ');
    expect(stop).not.toHaveBeenCalled();
    click('Xác nhận ngừng hoạt động');
    await screen.findByText('Đang sử dụng');
    click('Xác nhận ngừng hoạt động');
    await screen.findByText(/Ngừng hoạt động .* thành công/);
    expect(stop).toHaveBeenLastCalledWith(isArea ? area.id : building.id);
  });

  it.each(['areas', 'buildings'] as const)('cho phép thử kích hoạt lại %s sau lỗi', async tab => {
    const isArea = tab === 'areas';
    const activate = vi.spyOn(api, isArea ? 'activateArea' : 'activateBuilding')
      .mockRejectedValueOnce(new Error('Không thể kích hoạt')).mockResolvedValue(undefined);
    await open(tab, false);
    const action = isArea ? 'Kích hoạt lại' : 'Kích hoạt';
    click(action);
    await screen.findByText('Không thể kích hoạt');
    click(action);
    await screen.findByText(/Kích hoạt .* thành công/);
    expect(activate).toHaveBeenLastCalledWith(isArea ? area.id : building.id);
  });
});

describe('property forms preserve drafts and reset between editing sessions', () => {
  it('initializes the area form from its record and resets after close or record change', () => {
    const props = { ...formProps(), area };
    const view = render(<AreaModal {...props} />);
    expect(value('Tên khu vực (*)')).toBe(area.name);
    change('Tên khu vực (*)', 'Bản nháp');
    view.rerender(<AreaModal {...props} isOpen={false} />);
    view.rerender(<AreaModal {...props} />);
    expect(value('Tên khu vực (*)')).toBe(area.name);
    view.rerender(<AreaModal {...props} area={{ ...area, id: 'a2', name: 'Khu B' }} />);
    expect(value('Tên khu vực (*)')).toBe('Khu B');
    view.rerender(<AreaModal {...props} area={null} />);
    expect(value('Tên khu vực (*)')).toBe('');
  });

  it('closes with one Escape and ignores held Escape or a pending save', () => {
    const props = { ...formProps(), buildingId: building.id, floor: null };
    const view = render(<FloorModal {...props} />);
    const name = screen.getByLabelText('Tên tầng (*)');
    fireEvent.keyDown(name, {key:'Escape', repeat:true});
    expect(props.onClose).not.toHaveBeenCalled();
    view.rerender(<FloorModal {...props} isPending />);
    fireEvent.keyDown(screen.getByRole('dialog'), {key:'Escape'});
    expect(props.onClose).not.toHaveBeenCalled();
    view.rerender(<FloorModal {...props} />);
    fireEvent.keyDown(name, {key:'Escape'});
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('keeps floor level zero and resets the floor form when reopened or switched to create', () => {
    const props = { ...formProps(), buildingId: building.id, floor };
    const view = render(<FloorModal {...props} />);
    expect(value('Cấp tầng (*)')).toBe('0');
    change('Tên tầng (*)', 'Bản nháp');
    view.rerender(<FloorModal {...props} isOpen={false} />);
    view.rerender(<FloorModal {...props} />);
    expect(value('Tên tầng (*)')).toBe(floor.name);
    view.rerender(<FloorModal {...props} floor={null} />);
    expect(value('Tên tầng (*)')).toBe('');
    expect(value('Cấp tầng (*)')).toBe('1');
  });

  it.each([null, floor])('UC13_VAL_007 checks floor names for %o', current => {
    const props = { ...formProps(), buildingId: building.id, floor: current };
    render(<FloorModal {...props} />);
    const save = screen.getByRole('button', { name: current ? 'Lưu thay đổi' : 'Thêm tầng' });
    change('Tên tầng (*)', 'Đ'.repeat(101));
    fireEvent.click(save);
    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('100 ký tự. Vui lòng bớt 1 ký tự.');
    expect(value('Tên tầng (*)')).toHaveLength(101);
    change('Tên tầng (*)', 'Đ'.repeat(100));
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Đ'.repeat(100) }));
  });

  it.each([null, room])('UC13_VAL_007 checks both room fields for %o', current => {
    const props = { ...formProps(), buildingId: building.id, roomDetail: current, floors: [floor], onOpenAddFloor: vi.fn() };
    render(<RoomModal {...props} />);
    const save = screen.getByRole('button', { name: current ? 'Lưu thay đổi' : 'Khai báo phòng' });
    const code = 'A'.repeat(50);
    const name = 'ệ'.repeat(150);
    change('Mã phòng (*)', code + 'X');
    change('Tên phòng (*)', name + 'XY');
    fireEvent.click(save);
    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(document.activeElement?.id).toBe('room-code');
    change('Mã phòng (*)', code);
    expect(screen.getByRole('alert').textContent).toContain('150 ký tự. Vui lòng bớt 2 ký tự.');
    change('Tên phòng (*)', name);
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({code, name}));
  });

  it.each([null, floor])('rejects invalid levels before submit for %o', (current) => {
    const props = { ...formProps(), buildingId: building.id, floor: current };
    render(<FloorModal {...props} />);
    const level = screen.getByLabelText('Cấp tầng (*)');
    const submit = screen.getByRole('button', { name: current ? 'Lưu thay đổi' : 'Thêm tầng' }) as HTMLButtonElement;
    change('Tên tầng (*)', '   ');
    expect(submit.disabled).toBe(true);
    change('Tên tầng (*)', ' Tầng 2 ');
    for (const raw of ['2.5', '-1.5', '2,5', 'hai', '2a', '1e3', '2.0', '2147483648', '-2147483649', '', '-']) {
      change('Cấp tầng (*)', raw);
      if (raw === '-') expect(screen.queryByRole('alert')).toBeNull();
      fireEvent.blur(level);
      expect(value('Cấp tầng (*)')).toBe(raw);
      expect(submit.disabled).toBe(true);
      expect(screen.getByRole('alert').textContent).toBe(!raw ? 'Vui lòng nhập cấp tầng.'
        : raw.includes('21474836') ? 'Cấp tầng ngoài phạm vi cho phép.' : 'Cấp tầng phải là số nguyên.');
      fireEvent.submit(submit.form!);
    }
    expect(props.onSubmit).not.toHaveBeenCalled();
    for (const raw of ['-2', '-1', '0', '01', ' 2 ', '2147483647', '-2147483648']) {
      change('Cấp tầng (*)', raw);
      expect(screen.queryByRole('alert')).toBeNull();
      fireEvent.click(submit);
      expect(props.onSubmit).toHaveBeenLastCalledWith({ name: 'Tầng 2', level: Number(raw) });
    }
  });

  it('selects areas arriving asynchronously without erasing a new building draft', () => {
    const props = { ...formProps(), building: null, activeAreas: [] as Area[] };
    const view = render(<BuildingModal {...props} />);
    change('Tên tòa nhà (*)', 'Tòa mới');
    change('Địa chỉ tòa nhà (*)', 'Địa chỉ mới');
    view.rerender(<BuildingModal {...props} activeAreas={[area]} />);
    expect(value('Tên tòa nhà (*)')).toBe('Tòa mới');
    expect(value('Khu vực trực thuộc (*)')).toBe(area.id);
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tòa nhà' }));
    expect(props.onSubmit).toHaveBeenCalledWith({ areaId: area.id, name: 'Tòa mới', address: 'Địa chỉ mới' });
    view.rerender(<BuildingModal {...props} isOpen={false} />);
    view.rerender(<BuildingModal {...props} activeAreas={[area]} />);
    expect(value('Tên tòa nhà (*)')).toBe('');
  });

  it('preserves a valid target area across refreshes and falls back when it is removed', () => {
    const areaB = { ...area, id: 'a2', name: 'Khu B' };
    const areaC = { ...area, id: 'a3', name: 'Khu C' };
    const props = { ...formProps(), building, activeAreas: [area, areaB, areaC, { ...area, id: 'inactive', active: false }] };
    const view = render(<ChangeBuildingAreaModal {...props} />);
    expect(screen.queryByRole('option', { name: area.name })).toBeNull();
    expect(value('Khu vực chuyển đến (*)')).toBe(areaB.id);
    change('Khu vực chuyển đến (*)', areaC.id);
    view.rerender(<ChangeBuildingAreaModal {...props} activeAreas={props.activeAreas.map((item) => ({ ...item }))} />);
    expect(value('Khu vực chuyển đến (*)')).toBe(areaC.id);
    view.rerender(<ChangeBuildingAreaModal {...props} activeAreas={[area, areaB]} />);
    expect(value('Khu vực chuyển đến (*)')).toBe(areaB.id);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận chuyển khu vực' }));
    expect(props.onSubmit).toHaveBeenCalledWith({ targetAreaId: areaB.id });
  });

  it('keeps the room draft when floors arrive or refresh and resets when reopened', () => {
    const props = { ...formProps(), buildingId: building.id, floors: [] as Floor[], roomDetail: null, onOpenAddFloor: vi.fn() };
    const view = render(<RoomModal {...props} />);
    change('Mã phòng (*)', 'P202');
    change('Tên phòng (*)', 'Phòng mới');
    view.rerender(<RoomModal {...props} floors={[floor]} />);
    expect(value('Tầng trực thuộc (*)')).toBe(floor.id);
    const upperFloor = { ...floor, id: 'f2', name: 'Tầng 2', level: 2 };
    view.rerender(<RoomModal {...props} floors={[floor, upperFloor]} />);
    change('Tầng trực thuộc (*)', upperFloor.id);
    view.rerender(<RoomModal {...props} floors={[{ ...floor }, { ...upperFloor }]} />);
    expect(value('Mã phòng (*)')).toBe('P202');
    expect(value('Tầng trực thuộc (*)')).toBe(upperFloor.id);
    fireEvent.click(screen.getByRole('button', { name: 'Khai báo phòng' }));
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ floorId: upperFloor.id, code: 'P202', name: 'Phòng mới' }));
    view.rerender(<RoomModal {...props} isOpen={false} />);
    view.rerender(<RoomModal {...props} floors={[floor]} />);
    expect(value('Mã phòng (*)')).toBe('');
  });

  it('keeps an unchanged legacy rent but rejects a new over-limit rent', () => {
    const props = { ...formProps(), buildingId: building.id, floors: [floor],
      roomDetail: { ...room, defaultRent: 999999999999999 }, onOpenAddFloor: vi.fn() };
    render(<RoomModal {...props} />);
    const save = screen.getByRole('button', { name: 'Lưu thay đổi' });
    fireEvent.change(screen.getByLabelText(/Tên phòng/), {target:{value:'Phòng A mới'}});
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({defaultRent:999999999999999, name:'Phòng A mới'}));
    fireEvent.change(screen.getByLabelText(/Giá thuê/), {target:{value:'1000000000000'}});
    fireEvent.click(save);
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toContain('999.999.999.999 đồng');
  });

  it('preserves zero prices and submits only allowed fields for a locked room', () => {
    const props = { ...formProps(), buildingId: building.id, floors: [floor], roomDetail: { ...room, canEditBasicInfo: false }, onOpenAddFloor: vi.fn() };
    render(<RoomModal {...props} />);
    expect((screen.getByLabelText(/Mã phòng/) as HTMLInputElement).disabled).toBe(true);
    expect(value('Giá thuê mặc định (VNĐ/tháng) (*)')).toBe('0');
    expect(value('Tiền cọc mặc định (VNĐ) (*)')).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(props.onSubmit).toHaveBeenCalledWith({ defaultRent: 0, defaultDeposit: 0 });
  });
});

describe('property requests follow the current page and drawer', () => {
  it('discards the old room response when another room is opened', async () => {
    const oldDetail = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path.endsWith('/r1/detail')) return oldDetail.promise;
      if (path.endsWith('/r2/detail')) return ok({ ...room, id: 'r2', code: 'P202' });
      return ok({ tenancyHistory: [], stateHistory: [] });
    }));
    const props = { isOpen: true, roomId: 'r1', onClose: vi.fn(), onEditRoom: vi.fn(), onSessionExpired: vi.fn() };
    const view = render(<RoomDetailDrawer {...props} />);
    expect(screen.getByText('Đang tải thông tin chi tiết…')).toBeTruthy();
    view.rerender(<RoomDetailDrawer {...props} roomId="r2" />);
    await screen.findByRole('heading', { name: 'Phòng: P202' });
    await act(async () => oldDetail.resolve(ok(room)));
    expect(screen.queryByRole('heading', { name: 'Phòng: P101' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Phòng: P202' })).toBeTruthy();
  });

  it('resets the drawer tab on reopening and ignores an expired response after close', async () => {
    const pending = deferred<Response>();
    let expired = false;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input).endsWith('/detail')
      ? expired ? pending.promise : ok(room)
      : ok({ tenancyHistory: [], stateHistory: [] })));
    const props = { isOpen: true, roomId: room.id, initialTab: 'history' as const, onClose: vi.fn(), onEditRoom: vi.fn(), onSessionExpired: vi.fn() };
    const view = render(<RoomDetailDrawer {...props} />);
    await screen.findByText('Chưa có biến động trạng thái nào được ghi nhận.');
    fireEvent.click(screen.getByRole('button', { name: 'Thông tin cấu hình' }));
    view.rerender(<RoomDetailDrawer {...props} isOpen={false} />);
    expired = true;
    view.rerender(<RoomDetailDrawer {...props} />);
    expect(screen.getByRole('button', { name: /Biến động trạng thái/ }).classList.contains('is-active')).toBe(true);
    expect(screen.queryByRole('heading', { name: 'Phòng: P101' })).toBeNull();
    view.rerender(<RoomDetailDrawer {...props} isOpen={false} />);
    await act(async () => pending.resolve(failure(401, 'Expired')));
    expect(props.onSessionExpired).not.toHaveBeenCalled();
  });

  it('shows initial and manual reload progress and ignores bootstrap results after unmount', async () => {
    const initial = deferred<Response>();
    const reload = deferred<Response>();
    const pending = deferred<Response>();
    const areas = vi.fn().mockReturnValueOnce(initial.promise).mockReturnValueOnce(reload.promise).mockReturnValueOnce(pending.promise);
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input).endsWith('/areas') ? areas() : ok([])));
    const props = { route: { tab: 'areas' as const }, onNavigate: vi.fn(), onNavigateRooms: vi.fn(), onSessionExpired: vi.fn() };
    const view = render(<PropertiesPage {...props} />);
    expect(screen.getByText('Đang tải danh sách khu vực...')).toBeTruthy();
    await act(async () => initial.resolve(ok([area])));
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(screen.getByText('Đang tải danh sách khu vực...')).toBeTruthy();
    await act(async () => reload.resolve(ok([])));
    await screen.findByText('Chưa có khu vực nào');
    view.unmount();
    const second = render(<PropertiesPage {...props} />);
    second.unmount();
    await act(async () => pending.resolve(failure(401, 'Expired')));
    expect(props.onSessionExpired).not.toHaveBeenCalled();
  });

  it('keeps the current building floors and overview when older responses arrive late', async () => {
    const oldFloors = deferred<Response>();
    const oldOverview = deferred<Response>();
    const nextFloor = { ...floor, id: 'f2', buildingId: 'b2', name: 'Tầng B' };
    const overview = (buildingId: string, code: string) => ({ buildingId, buildingName: buildingId, address: '', floors: [{ floorId: 'f2', floorName: nextFloor.name, floorLevel: 1, rooms: [{ id: buildingId, code, name: code, status: 'VACANT', isMaintenance: false }] }] });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path.endsWith('/buildings')) return ok([building, { ...building, id: 'b2', name: 'Tòa B' }]);
      if (path.endsWith('/b1/floors')) return oldFloors.promise;
      if (path.endsWith('/b1/overview')) return oldOverview.promise;
      if (path.endsWith('/b2/floors')) return ok([nextFloor]);
      if (path.endsWith('/b2/overview')) return ok(overview('b2', 'P202'));
      return ok([]);
    }));
    render(<RoomsPage route={{ view: 'matrix', buildingId: 'b1' }} onNavigate={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByText('Đang tải sơ đồ tầng và phòng...')).toBeTruthy();
    await screen.findByRole('option', { name: /Tòa B/ });
    change('Tòa nhà:', 'b2');
    await screen.findByText('P202', { selector: '.room-card-code' });
    fireEvent.click(screen.getByRole('button', { name: '+ Khai báo phòng' }));
    await screen.findByRole('option', { name: /Tầng B/ });
    await act(async () => { oldFloors.resolve(ok([floor])); oldOverview.resolve(ok(overview('b1', 'P101'))); });
    expect(screen.queryByText('P101', { selector: '.room-card-code' })).toBeNull();
    expect(screen.queryByRole('option', { name: /Tầng trệt/ })).toBeNull();
    expect(value('Tầng trực thuộc (*)')).toBe(nextFloor.id);
  });

  it('keeps the newest search results when an earlier filter request finishes later', async () => {
    const initial = deferred<Response>();
    const filtered = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      if (url.pathname.endsWith('/rooms/search')) return url.searchParams.has('buildingId') ? filtered.promise : initial.promise;
      if (url.pathname.endsWith('/buildings')) return ok([building]);
      return ok([]);
    }));
    render(<RoomsPage route={{ view: 'table' }} onNavigate={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByText('Đang tra cứu danh sách phòng...')).toBeTruthy();
    await screen.findByRole('option', {name: building.name});
    fireEvent.change(screen.getByLabelText('Tòa nhà'), { target: { value: building.id } });
    await act(async () => filtered.resolve(ok([{ ...room, code: 'P202' }])));
    await screen.findByText('P202', { selector: 'strong' });
    await act(async () => initial.resolve(ok([room])));
    expect(screen.queryByText('P101', { selector: 'strong' })).toBeNull();
    expect(screen.getByText('P202', { selector: 'strong' })).toBeTruthy();
  });
});

describe('UC13 floor actions', () => {
  function showMatrix(outcome: 'stale' | 'conflict' | 'missing' | 'inactive') {
    let changed = false;
    const writes: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path.endsWith('/csrf')) return ok({ headerName: 'X-CSRF', token: 'test' });
      if (path.endsWith('/buildings')) return ok([{ ...building, active: outcome !== 'inactive' }]);
      if (path.endsWith('/floors/f1')) {
        changed = true;
        writes.push(String(init?.method));
        if (outcome === 'stale') return Response.json({ code: 'FLOOR_VERSION_CONFLICT', message: 'Tầng đã thay đổi' }, {status:409});
        return outcome === 'missing'
          ? Response.json({ message: 'Tầng được chọn không hợp lệ', fieldErrors: { floorId: 'Tầng được chọn không hợp lệ' } }, { status: 404 })
          : Response.json({ message: 'Không thể xóa tầng vì tầng này có 1 phòng.' }, { status: 409 });
      }
      const removed = changed && outcome === 'missing';
      if (path.endsWith('/floors')) return ok(removed ? [] : [floor]);
      if (path.endsWith('/overview')) return ok({
        buildingId: building.id, buildingName: building.name, address: '',
        floors: removed ? [] : [{ floorId: floor.id, version: Number(changed), floorName: changed && outcome === 'stale' ? 'Tầng mới nhất' : floor.name, floorLevel: 0,
          rooms: changed ? [{ id: 'r1', name: 'Phòng 401', code: 'P401', status: 'VACANT' }] : [] }],
      });
      return ok([]);
    }));
    render(<RoomsPage route={{ view: 'matrix', buildingId: building.id }} onNavigate={vi.fn()} onSessionExpired={vi.fn()} />);
    return writes;
  }

  it('cancels safely, then handles a new room added before confirmation', async () => {
    const writes = showMatrix('conflict');
    const open = async () => {
      fireEvent.click(await screen.findByRole('button', { name: /Thao tác khác cho/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Xóa tầng' }));
    };
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(writes).toEqual([]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tầng' }));
    await screen.findByText('P401', { selector: '.room-card-code' });
    expect(writes).toEqual(['DELETE']);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác khác cho/ }));
    expect(screen.queryByRole('button', { name: 'Xóa tầng' })).toBeNull();
    expect(screen.getAllByText(/Không thể xóa tầng vì tầng này có 1 phòng/).length).toBeGreaterThan(0);
  });

  it('requires an explicit reload after a concurrent floor edit', async () => {
    const writes = showMatrix('stale');
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa tầng' }));
    const save = screen.getByRole('button', { name: 'Lưu thay đổi' }) as HTMLButtonElement;
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Tên tầng (*)'), {target:{value:'Bản nháp'}});
    fireEvent.click(save);
    const reload = await screen.findByRole('button', {name:'Tải lại dữ liệu'});
    expect(screen.getByDisplayValue('Bản nháp')).toBeTruthy();
    expect(save.disabled).toBe(true);
    fireEvent.click(reload);
    expect(screen.getByDisplayValue('Tầng mới nhất')).toBeTruthy();
    expect(writes).toEqual(['PUT']);
  });

  it('closes a stale floor editor and refreshes the matrix', async () => {
    const writes = showMatrix('missing');
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa tầng' }));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Lưu thay đổi' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText('Tòa nhà chưa có tầng nào');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(writes).toEqual(['PUT']);
  });

  it('does not offer deletion in a read-only building', async () => {
    showMatrix('inactive');
    await screen.findByText(/bạn chỉ có thể xem sơ đồ hiện có/);
    await screen.findByRole('button', { name: 'Sửa tầng' });
    expect(screen.queryByRole('button', { name: /Thao tác khác cho/ })).toBeNull();
  });
});
