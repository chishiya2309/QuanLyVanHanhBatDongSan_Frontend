import type { RoomFilterParams, RoomSearchItem, RoomOverviewItem } from '../../types/properties';

const natural = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd').trim();

export function matchesRoom(room: RoomOverviewItem, filter: RoomFilterParams) {
  const q = fold(filter.keyword ?? '');
  return (!q || fold(room.code).includes(q) || fold(room.name).includes(q))
    && (!filter.status || room.status === filter.status || (filter.status === 'MAINTENANCE' && room.isMaintenance));
}

export function compareCode(a: RoomOverviewItem, b: RoomOverviewItem) {
  return natural.compare(a.code, b.code) || a.code.localeCompare(b.code, 'vi') || a.id.localeCompare(b.id);
}

export const sortOptions = {
  location: 'Vị trí và mã phòng',
  code: 'Mã phòng tăng dần', '-code': 'Mã phòng giảm dần',
  defaultRent: 'Giá thuê thấp đến cao', '-defaultRent': 'Giá thuê cao đến thấp',
  defaultDeposit: 'Tiền cọc thấp đến cao', '-defaultDeposit': 'Tiền cọc cao đến thấp',
  area: 'Diện tích nhỏ đến lớn', '-area': 'Diện tích lớn đến nhỏ',
};

export function listRooms(rows: RoomSearchItem[], filter: RoomFilterParams) {
  const sort = filter.sort || 'location';
  const key = sort.replace(/^-/, '');
  const direction = sort.startsWith('-') ? -1 : 1;
  return Array.from(new Map(rows.map(row => [row.id, row])).values())
    .filter(room => (!filter.floorId || filter.floorId === room.floorId) && matchesRoom(room, filter))
    .sort((a, b) => {
      const primary = key === 'code' ? natural.compare(a.code, b.code)
        : key === 'area' || key === 'defaultRent' || key === 'defaultDeposit' ? a[key] - b[key] : 0;
      return direction * primary || natural.compare(a.areaName, b.areaName)
        || natural.compare(a.buildingName, b.buildingName) || a.floorLevel - b.floorLevel || compareCode(a, b);
    });
}

export const statusLabels = {
  VACANT: 'Đang trống', OCCUPIED: 'Đang thuê', RESERVED: 'Đã đặt cọc', MAINTENANCE: 'Bảo trì',
};

export function revealItem(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const rect = el.getBoundingClientRect();
  if (rect.top < 140 || rect.bottom > window.innerHeight)
    el.scrollIntoView?.({ block: 'center', inline: 'nearest' });
}
