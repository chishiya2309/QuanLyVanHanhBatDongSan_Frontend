import type { AvailableRoomForDeposit as Room } from '../types/depositContract';
import { fold } from './customerSearch';

const order = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });

export function sortRooms(rooms: Room[]) {
  return [...rooms].sort((a, b) => order.compare(a.buildingName, b.buildingName)
    || a.buildingId.localeCompare(b.buildingId) || a.floorLevel - b.floorLevel
    || order.compare(a.code, b.code) || a.id.localeCompare(b.id));
}

export function roomTerms(query: string) {
  return fold(query).trim().replace(/\s+/g, ' ').match(/tang -?\d+|\S+/g) ?? [];
}

export function matchesRoom(room: Room, terms: string[], building: string, floor: string) {
  if (building && building !== room.buildingId) return false;
  if (floor && floor !== String(room.floorLevel)) return false;
  const label = fold([room.code, room.name, room.buildingName, 'Tầng', room.floorLevel].join(' '));
  return terms.every(term => term.startsWith('tang ') ? term === 'tang ' + room.floorLevel : label.includes(term));
}
