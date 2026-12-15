import { describe, expect, it } from 'vitest';
import { listRooms } from '../src/components/properties/roomList';
import { parseRoomsRoute, roomsUrl } from '../src/utils/propertyNavigation';
import type { RoomSearchItem } from '../src/types/properties';

function row(code: string, changes: Partial<RoomSearchItem> = {}): RoomSearchItem {
  return {
    id:code, code, name:'Phòng Đôi', area:22, defaultRent:100, defaultDeposit:200,
    buildingId:'a', buildingName:'Nhà A', areaId:'1', areaName:'Khu A', floorId:'f1',
    floorName:'Tầng 1', floorLevel:1, status:'VACANT', isMaintenance:false, ...changes,
  };
}

describe('UC13_UX_009', () => {
  it('orders by level then natural code, preserving distinct punctuation and IDs', () => {
    const rooms = ['P1113','P112','P111','P1','P10','P2','P2'].map(code => row(code));
    rooms.push(row('KHO', {floorLevel:-1}));
    expect(listRooms(rooms, {}).map(r => r.code)).toEqual(['KHO','P1','P2','P10','P111','P112','P1113']);
    expect(listRooms([row('P101_A'),row('P101-A'),row('P101')], {})).toHaveLength(3);
  });
  it('matches Vietnamese names without accents, maintenance, floor and price together', () => {
    const a = row('A', {status:'OCCUPIED', isMaintenance:true});
    const b = row('B', {defaultRent:500, isMaintenance:true});
    const rooms = [a,b,row('C'),row('D',{floorId:'f2',isMaintenance:true})];
    expect(listRooms(rooms, {keyword:'PHONG DOI', status:'MAINTENANCE', floorId:'f1', sort:'-defaultRent'})).toEqual([b,a]);
  });
  it('keeps paging and filters in the return URL', () => {
    const state = {view:'table' as const, keyword:'Phòng 2', buildingId:'a', floorId:'f1', size:50, page:3, sort:'-area'};
    expect(parseRoomsRoute('/rooms', roomsUrl(state).split('?')[1])).toMatchObject(state);
  });
  it('keeps 500 records stable across sort operations', () => {
    const rooms = Array.from({length:500}, (_,i) => row('P' + (500-i)));
    expect(listRooms(rooms, {}).slice(19,21).map(r=>r.code)).toEqual(['P20','P21']);
    expect(listRooms(rooms, {sort:'-code'})[0].code).toBe('P500');
    expect(rooms[0].code).toBe('P500');
  });
});
