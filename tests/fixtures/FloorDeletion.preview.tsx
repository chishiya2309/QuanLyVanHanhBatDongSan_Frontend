import { createRoot } from 'react-dom/client';
import { RoomsPage } from '../../src/components/properties/RoomsPage';
import '../../src/index.css';

const building = { id: 'a', name: 'Tòa nhà A', active: true };
const initial = [1, 4].map(level => ({ id: 'f' + level, name: 'Tầng ' + level, buildingId: 'a', level, version: 0, roomCount: 0 }));
const ok = (data: unknown) => Response.json({ data });
const invalid = 'Tầng được chọn không hợp lệ';
window.fetch = async (input, options) => {
  const path = String(input);
  const floors: typeof initial = JSON.parse(localStorage.getItem('uc13-floors') ?? JSON.stringify(initial));
  const examples = Array.from({length: 25}, (_, i) => ({
    code: i === 0 ? 'A'.repeat(50) : 'P' + i,
    name: i === 0 ? 'ệ'.repeat(150) : 'Phòng Đẹp ' + i, floorId:'f1', area: 30 + i, defaultRent: 5000000 - i, defaultDeposit:0,
  }));
  const rows = [...(location.search.includes('demo') ? examples : []),
    ...JSON.parse(sessionStorage.getItem('uc13-saves') ?? '[]')].map((row,i) => ({
      ...row, id:'r'+i, buildingId:'a', buildingName:building.name, areaName:'Khu A',
      floorName: floors.find(f => f.id === row.floorId)?.name, floorLevel:1,
      status:i === 0 ? 'OCCUPIED' : 'VACANT', isMaintenance:i === 0,
    }));
  if (path.includes('/rooms/search')) return ok(rows);
  if (path.endsWith('/csrf')) return ok({ token: 'preview', headerName: 'X-CSRF-TOKEN' });
  if (path.endsWith('/buildings')) return ok([building]);
  if (path.endsWith('/areas')) return ok([]);
  if (options?.method === 'PUT') {
    const floor = floors.find(f => path.endsWith('/' + f.id))!;
    const payload = JSON.parse(String(options.body));
    if (payload.version !== floor.version) return Response.json({code: 'FLOOR_VERSION_CONFLICT'}, {status:409});
    Object.assign(floor, payload, {version: floor.version + 1});
    localStorage.setItem('uc13-floors', JSON.stringify(floors));
    return ok(floor);
  }
  if (path.endsWith('/overview') && sessionStorage.getItem('uc13-offline')) throw new TypeError('offline');
  if (path.endsWith('/overview')) return ok({ buildingId: 'a', buildingName: building.name,
    floors: floors.map(f => ({ floorId: f.id, floorName: f.name, version: f.version, floorLevel: f.level, rooms: rows.filter(row => row.floorId === f.id) })) });
  if (options?.method === 'DELETE' && path.includes('/buildings/a/floors/')) {
    localStorage.setItem('uc13-floors', JSON.stringify(floors.filter(f => !path.endsWith('/' + f.id))));
    return new Response(null, { status: 204 });
  }
  if (path.endsWith('/floors')) {
    if (options?.method === 'POST') {
      const added = { ...JSON.parse(String(options.body)), id: 'new', buildingId: 'a', version: 0, roomCount: 0 };
      sessionStorage.setItem('uc13-floor-request', String(options.body));
      if (floors.some(f => f.level === added.level)) {
        const message = 'Cấp tầng đã tồn tại trong tòa nhà này';
        return Response.json({ message, fieldErrors: { level: message } }, { status: 409 });
      }
      localStorage.setItem('uc13-floors', JSON.stringify([...floors, added]));
      return ok(added);
    }
    if (sessionStorage.getItem('uc13-offline')) throw new TypeError('offline');
    return ok(floors);
  }
  if (path.endsWith('/rooms') && options?.method === 'POST') {
    const draft = JSON.parse(String(options.body));
    if (!floors.some(f => f.id === draft.floorId)) {
      return Response.json({ message: invalid, fieldErrors: { floorId: invalid } }, { status: 404 });
    }
    if (draft.code === 'P101') {
      return Response.json({ code: 'ROOM_CODE_DUPLICATE', message: 'Mã phòng đã tồn tại trong tầng này' }, { status: 409 });
    }
    const saves = JSON.parse(sessionStorage.getItem('uc13-saves') ?? '[]');
    sessionStorage.setItem('uc13-saves', JSON.stringify([...saves, draft]));
    return ok({...draft, id:'r'+rows.length});
  }
  throw new Error(path);
};

createRoot(document.getElementById('root')!).render(
  <RoomsPage route={{ view: 'matrix', buildingId: 'a' }} onNavigate={() => {}} onSessionExpired={() => {}} />
);
