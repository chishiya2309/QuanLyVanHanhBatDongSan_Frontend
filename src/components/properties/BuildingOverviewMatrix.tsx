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
  overview,
  loading,
  readOnly = false,
  onOpenAddFloor,
  onOpenEditFloor,
  onDeleteFloor,
  onOpenAddRoom,
  onSelectRoom,
}) => {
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
        return <span className="prop-badge prop-badge--reserved">Đang cọc {item.isMaintenance ? '· Bảo trì' : ''}</span>;
      case 'MAINTENANCE':
        return <span className="prop-badge prop-badge--maint">Bảo trì</span>;
      case 'VACANT':
      default:
        return <span className="prop-badge prop-badge--vacant">Đang trống</span>;
    }
  };

  return (
    <div className="matrix-container">
      {overview.floors.map((floor) => {
        const total = floor.rooms.length;
        const occupied = floor.rooms.filter((r) => r.status === 'OCCUPIED' || r.status === 'RESERVED').length;
        const rate = total > 0 ? Math.round((occupied / total) * 100) : 0;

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
          <section key={floor.floorId} className="floor-section" aria-label={`Tầng ${floor.floorName}`}>
            <header className="floor-header">
              <div className="floor-header-title">
                <h3>
                  {floor.floorName} (Cấp {floor.floorLevel})
                </h3>
                <span className="floor-occupancy">
                  {total} phòng, {occupied} đã ở/cọc ({rate}%)
                </span>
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

            {floor.rooms.length === 0 ? (
              <div className="floor-empty">
                <p>Tầng này chưa có phòng nào.</p>
                <button
                  type="button"
                  className="prop-link-action"
                  onClick={() => onOpenAddRoom(floor.floorId)}
                >
                  + Khai báo phòng vào tầng này
                </button>
              </div>
            ) : (
              <div className="floor-rooms-grid">
                {floor.rooms.map((room) => (
                  <article
                    key={room.id}
                    className="room-card"
                    onClick={() => onSelectRoom(room.id, 'detail')}
                    title="Nhấn để xem chi tiết phòng"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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

