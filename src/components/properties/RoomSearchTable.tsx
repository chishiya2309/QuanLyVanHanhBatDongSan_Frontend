import { sortOptions, revealItem } from './roomList';
import React from 'react';
import type { Area, Building, Floor, RoomSearchItem, RoomFilterParams } from '../../types/properties';

interface RoomSearchTableProps {
  rooms: RoomSearchItem[];
  loading: boolean;
  areas: Area[];
  buildings: Building[];
  floors: Floor[];
  filterParams: RoomFilterParams;
  onFilterChange: (params: RoomFilterParams) => void;
  target?: string;
  onServices: (id: string) => void;
  onTenancy: (id: string) => void;
  onSelectRoom: (roomId: string, action: 'detail' | 'history' | 'edit') => void;
  onConfigurePaymentPolicy?: (roomId: string) => void;
}

export const RoomSearchTable: React.FC<RoomSearchTableProps> = ({
  rooms,
  loading,
  areas,
  buildings,
  floors,
  filterParams,
  onFilterChange,
  target, onServices, onTenancy,
  onSelectRoom,
  onConfigurePaymentPolicy,
}) => {
  const renderBadge = (status: string, isMaintenance: boolean) => {
    switch (status) {
      case 'OCCUPIED':
        return <span className="prop-badge prop-badge--occupied">Đang thuê {isMaintenance ? '· Bảo trì' : ''}</span>;
      case 'RESERVED':
        return <span className="prop-badge prop-badge--reserved">Đã đặt cọc {isMaintenance ? '· Bảo trì' : ''}</span>;
      case 'MAINTENANCE':
        return <span className="prop-badge prop-badge--maint">Bảo trì</span>;
      case 'VACANT':
      default:
        return <span className="prop-badge prop-badge--vacant">Đang trống</span>;
    }
  };

  const size = filterParams.size || 20;
  const pages = Math.max(1, Math.ceil(rooms.length / size));
  const page = Math.min(filterParams.page || 1, pages);
  const start = (page - 1) * size;
  const changePage = (next: number) => {
    onFilterChange({ ...filterParams, page: next });
    document.getElementById('room-results')?.scrollIntoView?.({ block: 'start' });
  };
  React.useEffect(() => {
    if (target && !loading) revealItem(target);
  }, [target, loading, page]);
  return (
    <div>
      <div className="room-scopes">
          <select className="prop-select" aria-label="Khu vực"
            value={filterParams.areaId || ''}
            onChange={(e) => onFilterChange({ ...filterParams, areaId: e.target.value || undefined, buildingId: undefined, floorId: undefined })}
          >
            <option value="">Tất cả khu vực</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            className="prop-select"
            aria-label="Tòa nhà" value={filterParams.buildingId || ''}
            onChange={(e) => onFilterChange({ ...filterParams, buildingId: e.target.value || undefined, floorId: undefined })}
          >
            <option value="">Tất cả tòa nhà</option>
            {buildings
              .filter((b) => !filterParams.areaId || b.areaId === filterParams.areaId)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>

          <select
            className="prop-select"
            disabled={!filterParams.buildingId} aria-label="Tầng" value={filterParams.floorId || ''}
            onChange={(e) => onFilterChange({ ...filterParams, floorId: e.target.value || undefined })}
          >
            <option value="">Tất cả tầng</option>
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} (Cấp {f.level})
              </option>
            ))}
          </select>

      </div>
      <div className="room-results" id="room-results">
        <strong role="status">{loading ? 'Đang tải…' : rooms.length + ' phòng phù hợp'}</strong>
        <label>Sắp xếp <select className="prop-select" value={filterParams.sort || 'location'}
          onChange={e => onFilterChange({...filterParams, sort:e.target.value, page:1})}>
          {Object.entries(sortOptions).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      {loading ? (
        <p className="prop-loading-state">Đang tra cứu danh sách phòng...</p>
      ) : rooms.length === 0 ? (
        <div className="prop-empty">
          <h3>Không tìm thấy phòng phù hợp</h3>
          <p>Thử điều chỉnh lại từ khóa hoặc xóa bớt tiêu chí lọc.</p>
        </div>
      ) : (
        <div className={`prop-table-wrap${loading ? ' is-loading' : ''}`} aria-busy={loading}>
          <table className="prop-table room-results-table">
            <thead>
              <tr>
                <th>Phòng</th>
                <th>Vị trí</th>
                <th>Diện tích</th>
                <th>Giá thuê & tiền cọc</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rooms.slice(start, start + size).map((room) => (
                <tr key={room.id} id={'room-' + room.id} className={target === 'room-' + room.id ? 'room-highlight' : undefined}>
                  <td><strong>{room.code}</strong><small>{room.name}</small></td>
                  <td data-label="Vị trí">{!filterParams.buildingId && <strong>{room.buildingName}</strong>}
                    <small>{room.floorName}{!filterParams.buildingId && ' · ' + room.areaName}</small>
                  </td>
                  <td data-label="Diện tích">{room.area} m²</td>
                  <td data-label="Giá thuê">
                    <strong>{room.defaultRent?.toLocaleString('vi-VN')} đ</strong>
                    <div style={{ color: 'var(--color-muted)', fontSize: 'var(--text-xs)' }}>
                      Cọc: {room.defaultDeposit?.toLocaleString('vi-VN')} đ
                    </div>
                  </td>
                  <td data-label="Trạng thái">{renderBadge(room.status, room.isMaintenance)}</td>
                  <td>
                    <div className="room-row-actions">
                      <button type="button" className="prop-link-action" onClick={() => onSelectRoom(room.id, 'detail')}>Chi tiết</button>
                      <button type="button" className="prop-link-action" onClick={() => onSelectRoom(room.id, 'edit')}>Sửa</button>
                      <details onBlur={e => {
                        if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
                      }} onKeyDown={e => {
                        if (e.key === 'Escape') {
                          e.currentTarget.open = false;
                          e.currentTarget.querySelector('summary')?.focus();
                        }
                      }}>
                        <summary aria-label={'Thao tác khác cho phòng ' + room.code}>⋯</summary>
                        <div onClick={e => { if (e.currentTarget.parentElement) e.currentTarget.parentElement.removeAttribute('open'); }}>
                          <button type="button" onClick={() => onTenancy(room.id)}>Lịch sử lưu trú</button>
                          <button type="button" onClick={() => onSelectRoom(room.id, 'history')}>Biến động trạng thái</button>
                          <button type="button" onClick={() => onServices(room.id)}>Cấu hình dịch vụ</button>
                          {onConfigurePaymentPolicy && <button type="button" onClick={() => onConfigurePaymentPolicy(room.id)}>Cấu hình thanh toán</button>}
                        </div>
                      </details>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="room-pages">
            <span>{start + 1}–{Math.min(start + size, rooms.length)} trong {rooms.length} phòng</span>
            <label>Số dòng <select className="prop-select" value={size}
              onChange={e => onFilterChange({...filterParams, size:Number(e.target.value), page:1})}>
              {[20,50,100].map(n => <option key={n}>{n}</option>)}
            </select></label>
            <button className="prop-btn" disabled={page <= 1} onClick={() => changePage(page - 1)}>Trước</button>
            <label>Trang <select className="prop-select" value={page} onChange={e => changePage(Number(e.target.value))}>
              {Array.from({length:pages}, (_,i) => <option key={i}>{i+1}</option>)}
            </select> / {pages}</label>
            <button className="prop-btn" disabled={page >= pages} onClick={() => changePage(page + 1)}>Sau</button>
          </div>
        </div>
      )}
    </div>
  );
};

