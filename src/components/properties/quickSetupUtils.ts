export interface RoomSpec {
  code: string;
  name: string;
}

export interface FloorRoomBatch {
  floorLevel: number;
  floorName: string;
  rooms: RoomSpec[];
}

export const MAX_QUICK_ROOMS = 50;
export const MAX_QUICK_FLOORS = 10;
export const MAX_TOTAL_BULK_ROOMS = 100;

export function buildRoomSpecs(prefix: string, count: number): RoomSpec[] {
  const cleanPrefix = prefix.trim().toUpperCase() || 'P';
  const safeCount = Math.max(1, Math.min(MAX_QUICK_ROOMS, Math.floor(count)));
  const padLen = safeCount >= 10 ? 2 : 1;
  return Array.from({ length: safeCount }, (_, index) => {
    const num = String(index + 1).padStart(padLen, '0');
    const code = `${cleanPrefix}${num}`;
    return { code, name: `Phòng ${code}` };
  });
}

export function buildMultiFloorRoomSpecs(
  prefix: string,
  floorCount: number,
  roomsPerFloor: number,
  startFloorLevel = 1,
): FloorRoomBatch[] {
  const cleanPrefix = prefix.trim().toUpperCase() || 'P';
  const safeFloors = Math.max(1, Math.min(MAX_QUICK_FLOORS, Math.floor(floorCount)));
  const safePerFloor = Math.max(1, Math.min(MAX_QUICK_ROOMS, Math.floor(roomsPerFloor)));
  const safeStart = Math.max(1, Math.floor(startFloorLevel));

  if (safeFloors === 1) {
    return [
      {
        floorLevel: safeStart,
        floorName: safeStart === 1 ? 'Tầng trệt' : `Tầng ${safeStart}`,
        rooms: buildRoomSpecs(cleanPrefix, safePerFloor),
      },
    ];
  }

  return Array.from({ length: safeFloors }, (_, fIdx) => {
    const level = safeStart + fIdx;
    const rooms: RoomSpec[] = Array.from({ length: safePerFloor }, (_, rIdx) => {
      const roomNum = String(rIdx + 1).padStart(2, '0');
      const code = `${cleanPrefix}${level}${roomNum}`;
      return { code, name: `Phòng ${code}` };
    });
    return {
      floorLevel: level,
      floorName: `Tầng ${level}`,
      rooms,
    };
  });
}
