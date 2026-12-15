import { compareCode, matchesRoom, revealItem, statusLabels } from './roomList';
import type { RoomFilterParams } from '../../types/properties';
import React from 'react';
import type { BuildingOverview, Floor, RoomOverviewItem } from '../../types/properties';

function FloorActions({ floor, onDelete }: { floor: Floor; onDelete: (floor: Floor) => void }) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement>(null);
  return (
    <div className="floor-more" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} type="button" className="prop-btn prop-btn--sm prop-btn--outline"
        aria-label={'Thao tác khác cho ' + floor.name} aria-expanded={open}
        onClick={() => setOpen(!open)}>⋯</button>
      {open && <div className="floor-more-panel">
        {floor.roomCount > 0
          ? <span role="status">Không thể xóa tầng vì tầng này có {floor.roomCount} phòng.</span>
          : <button type="button" className="prop-btn prop-btn--danger" onClick={() => {
            setOpen(false);
            trigger.current?.focus();
            onDelete(floor);
          }}>Xóa tầng</button>}
      </div>}
    </div>
  );
}

interface BuildingOverviewMatrixProps {
  filter: RoomFilterParams;
  onFloor: (id?: string) => void;
  target?: string;
  overview: BuildingOverview | null;
  loading: boolean;
  readOnly?: boolean;
  onOpenAddFloor: () => void;
  onOpenEditFloor: (floor: Floor) => void;
  onDeleteFloor: (floor: Floor) => void;
  onOpenAddRoom: (floorId?: string) => void;
  onSelectRoom: (roomId: string, action: 'detail' | 'history' | 'edit') => void;
}

export const BuildingOverviewMatrix: React.FC<BuildingOverviewMatrixProps> = ({
  overview, filter, onFloor, target,
  loading,
  readOnly = false,
  onOpenAddFloor,
  onOpenEditFloor,
  onDeleteFloor,
  onOpenAddRoom,
  onSelectRoom,
}) => {
  const storageKey = 'rentops:folds:' + overview?.buildingId;
  const [folds, setFolds] = React.useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '{}') ?? {}; } catch { return {}; }
  });
  function remember(next: Record<string, boolean>) {
    setFolds(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Session only. */ }
  }
  const [lastTarget, setLastTarget] = React.useState<string>();
  if (lastTarget !== target) {
    setLastTarget(target);
    const floor = overview?.floors.find(f => target === 'floor-' + f.floorId || f.rooms.some(r => target === 'room-' + r.id));
    if (floor) setFolds({ ...folds, [floor.floorId]: false, ['search-' + floor.floorId]: false });
  }
  React.useEffect(() => {
    if (target) revealItem(target);
  }, [target]);
  if (loading) {
    return <p className="prop-loading-state">Đang tải sơ đồ tầng và phòng...</p>;
  }

  if (!overview || overview.floors.length === 0) {
    return (
      <div className="prop-empty">
        <h3>Tòa nhà chưa có tầng nào</h3>
        <p>
          {readOnly
            ? 'Tòa nhà đang ngừng hoạt động nên không thể thêm tầng hoặc khai báo phòng mới.'
            : 'Bắt đầu xây dựng sơ đồ mặt bằng bằng cách thêm tầng đầu tiên cho tòa nhà này.'}
        </p>
        {!readOnly && (
          <button type="button" className="prop-btn prop-btn--primary" onClick={onOpenAddFloor}>
            + Thêm tầng đầu tiên
          </button>
        )}
      </div>
    );
  }

  const renderBadge = (item: RoomOverviewItem) => {
    switch (item.status) {
      case 'OCCUPIED':
        return <span className="prop-badge prop-badge--occupied">Đang thuê {item.isMaintenance ? '· Bảo trì' : ''}</span>;
      case 'RESERVED':
        return <span className="prop-badge prop-badge--reserved">Đã đặt cọc {item.isMaintenance ? '· Bảo trì' : ''}</span>;
      case 'MAINTENANCE':
        return <span className="prop-badge prop-badge--maint">Bảo trì</span>;
      case 'VACANT':
      default:
        return <span className="prop-badge prop-badge--vacant">Đang trống</span>;
    }
  };

  const floors = overview.floors.map(floor => ({
    ...floor,
    rooms: Array.from(new Map(floor.rooms.map(room => [room.id, room])).values()),
  })).sort((a, b) => a.floorLevel - b.floorLevel);
  const searching = Boolean(filter.keyword?.trim() || filter.status);
  const sections = floors.filter(f => !filter.floorId || filter.floorId === f.floorId)
    .map(floor => ({ floor, rooms: floor.rooms.filter(room => matchesRoom(room, filter)).sort(compareCode) }))
    .filter(section => !searching || section.rooms.length);
  const foldKey = (id: string) => searching ? 'search-' + id : id;
  const expanded = (id: string) => !folds[foldKey(id)];
  const collapse = sections.some(({floor, rooms}) => rooms.length && expanded(floor.floorId));
  return (
    <div className="matrix-container">
      <nav className="room-jumps" aria-label="Chọn tầng">
        <div>
          <button type="button" aria-pressed={!filter.floorId} onClick={() => onFloor()}>Tất cả</button>
          {floors.map(f => <button type="button" key={f.floorId} title={f.floorName} aria-label={'Chọn ' + f.floorName}
            aria-pressed={filter.floorId === f.floorId} onClick={() => {
              remember({...folds, [foldKey(f.floorId)]: false});
              onFloor(f.floorId);
            }}>{f.floorLevel < 0 ? 'B' + -f.floorLevel : f.floorLevel || 'Trệt'}</button>)}
        </div>
        {sections.some(s => s.rooms.length > 0) && <button type="button" onClick={() =>
          remember({...folds, ...Object.fromEntries(sections.map(s => [foldKey(s.floor.floorId), collapse]))})}>
          {collapse ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}</button>}
      </nav>
      {searching && <p role="status">{sections.reduce((n, s) => n + s.rooms.length, 0)} phòng phù hợp</p>}
      {!sections.length && <p className="prop-empty">Không có phòng phù hợp. Hãy đổi tầng hoặc xóa bộ lọc.</p>}
      {sections.map(({floor, rooms}) => {
        const total = floor.rooms.length;
        const open = expanded(floor.floorId);
        const stats = Object.entries(statusLabels).map(([status, label]) => {
          const count = floor.rooms.filter(room => status === 'MAINTENANCE'
            ? room.isMaintenance || room.status === status : room.status === status).length;
          return count ? count + ' ' + label.toLowerCase() : '';
        }).filter(Boolean);
        const floorObj: Floor = {
          id: floor.floorId,
          buildingId: overview.buildingId,
          name: floor.floorName,
          level: floor.floorLevel,
          roomCount: floor.rooms.length,
          version: floor.version,
          createdAt: floor.createdAt,
          updatedAt: floor.updatedAt,
        };

        return (
          <section key={floor.floorId} id={'floor-' + floor.floorId} className={target === 'floor-' + floor.floorId ? 'floor-section room-highlight' : 'floor-section'} aria-label={`Tầng ${floor.floorName}`}>
            <header className="floor-header">
              <div className="floor-header-title">
                <h3>{total ? <button type="button" className="floor-toggle" aria-expanded={open}
                  onClick={() => remember({...folds, [foldKey(floor.floorId)]: open})}>
                  <span aria-hidden="true">{open ? '▾' : '▸'} </span>{floor.floorName} (Cấp {floor.floorLevel})
                </button> : floor.floorName + ' (Cấp ' + floor.floorLevel + ')'}</h3>
                <span className="floor-occupancy">{total ? [searching ? rooms.length + '/' + total + ' phòng' : total + ' phòng', ...stats].join(' · ') : 'Chưa có phòng'}</span>
              </div>
              <div className="floor-actions">
                <button
                  type="button"
                  className="prop-btn prop-btn--sm prop-btn--outline"
                  onClick={() => onOpenEditFloor(floorObj)}
                  disabled={readOnly}
                  title={readOnly ? 'Tòa nhà đang ngừng hoạt động' : undefined}
                >
                  Sửa tầng
                </button>
                {!readOnly && <FloorActions floor={floorObj} onDelete={onDeleteFloor} />}
                <button
                  type="button"
                  className="prop-btn prop-btn--sm prop-btn--primary"
                  onClick={() => onOpenAddRoom(floor.floorId)}
                  disabled={readOnly}
                  title={readOnly ? 'Tòa nhà đang ngừng hoạt động' : undefined}
                >
                  + Thêm phòng
                </button>
              </div>
            </header>

            {rooms.length > 0 && open && (
              <div className="floor-rooms-grid">
                {rooms.map((room) => (
                  <article
                    key={room.id}
                    id={'room-' + room.id}
                    className={target === 'room-' + room.id ? 'room-card room-highlight' : 'room-card'}
                    onClick={() => onSelectRoom(room.id, 'detail')}
                    title="Nhấn để xem chi tiết phòng"
                  >
                    <div className="room-card-head">
                      <span className="room-card-code">{room.code}</span>
                      {renderBadge(room)}
                    </div>
                    <div className="room-card-name">{room.name}</div>
                    <div className="room-card-footer" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="prop-link-action"
                        onClick={() => onSelectRoom(room.id, 'detail')}
                      >
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        className="prop-link-action"
                        onClick={() => onSelectRoom(room.id, 'edit')}
                      >
                        Sửa
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};

