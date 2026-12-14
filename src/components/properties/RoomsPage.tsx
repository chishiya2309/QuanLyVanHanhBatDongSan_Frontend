import React, { useState, useEffect, useCallback, useRef } from 'react';
import type {
  Area,
  Building,
  Floor,
  BuildingOverview,
  RoomSearchItem,
  RoomDetail,
  RoomsRoute,
  CreateFloorInput,
  UpdateFloorInput,
  CreateRoomInput,
  UpdateRoomInput,
  RoomFilterParams,
} from '../../types/properties';
import {
  getAreas,
  getBuildings,
  getFloors,
  createFloor,
  updateFloor,
  deleteFloor,
  createRoom,
  getRoomDetail,
  updateRoom,
  searchRooms,
  getBuildingOverview,
  PropertyApiError,
} from '../../services/propertiesApi';
import { BuildingOverviewMatrix } from './BuildingOverviewMatrix';
import { RoomSearchTable } from './RoomSearchTable';
import { PropertyDialog } from './PropertyDialog';
import { FloorModal } from './FloorModal';
import { RoomModal } from './RoomModal';
import { RoomDetailDrawer } from './RoomDetailDrawer';
import { PropertyToast, type PropertyToastNotice } from './PropertyToast';
import './properties.css';
import { roomsUrl } from '../../utils/propertyNavigation';
import { roomServicesUrl } from '../../utils/roomServiceNavigation';
import { paymentPolicyUrl } from '../../utils/roomPaymentPolicyNavigation';

interface RoomsPageProps {
  route: RoomsRoute;
  onNavigate: (url: string) => void;
  onSessionExpired: () => void;
}

export const RoomsPage: React.FC<RoomsPageProps> = ({
  route,
  onNavigate,
  onSessionExpired,
}) => {
  const [viewMode, setViewMode] = useState<'matrix' | 'table'>(route.view || 'matrix');

  // Hierarchy Data
  const [areas, setAreas] = useState<Area[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(route.buildingId || '');
  const [floors, setFloors] = useState<Floor[]>([]);

  // Overview Data (for Matrix View)
  const [overview, setOverview] = useState<BuildingOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(route.view === 'matrix' && Boolean(route.buildingId));

  // Search Results (for Table View)
  const [searchResults, setSearchResults] = useState<RoomSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(route.view === 'table');
  const [filterParams, setFilterParams] = useState<RoomFilterParams>({
    buildingId: route.buildingId || undefined,
    floorId: route.floorId || undefined,
    keyword: route.keyword,
    areaId: route.areaId,
    status: route.status,
  });
  const [appliedFilterParams, setAppliedFilterParams] = useState<RoomFilterParams>({
    buildingId: route.buildingId || undefined,
    floorId: route.floorId || undefined,
    keyword: route.keyword,
    areaId: route.areaId,
    status: route.status,
  });

  // Banners & Notifications
  const noticeSeqRef = useRef(0);
  const [banner, setBannerState] = useState<PropertyToastNotice | null>(null);
  const setBanner = useCallback((next: { kind: 'success' | 'error'; message: string } | null) => {
    if (!next) {
      setBannerState(null);
      return;
    }
    noticeSeqRef.current += 1;
    setBannerState({ id: noticeSeqRef.current, ...next });
  }, []);
  const handleDismissBanner = useCallback(() => setBannerState(null), []);

  // Modals & Drawers
  const [deletingFloor, setDeletingFloor] = useState<Floor | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [floorRetry, setFloorRetry] = useState(false);
  const [buildingUnavailable, setBuildingUnavailable] = useState(false);
  const [floorRecovery, setFloorRecovery] = useState<
    | { state: 'check'; input: CreateFloorInput }
    | { state: 'matched'; floor: Floor }
    | { state: 'blocked' | 'retry' }
  >();
  const [floorModalOpen, setFloorModalOpen] = useState(false);
  const [selectedFloor, setSelectedFloor] = useState<Floor | null>(null);
  const [floorModalPending, setFloorModalPending] = useState(false);
  const [floorModalError, setFloorModalError] = useState<string | null>(null);
  const [floorModalFieldErrors, setFloorModalFieldErrors] = useState<Record<string, string>>({});

  const [roomModalOpen, setRoomModalOpen] = useState(route.action === 'create');
  const [preselectedFloorId, setPreselectedFloorId] = useState<string | null>(
    route.action === 'create' ? (route.floorId ?? null) : null
  );
  const [selectedRoomDetail, setSelectedRoomDetail] = useState<RoomDetail | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(
    (route.action === 'detail' || route.action === 'history') && !!route.roomId
  );
  const [drawerRoomId, setDrawerRoomId] = useState<string | null>(route.roomId || null);
  const [drawerInitialTab, setDrawerInitialTab] = useState<'detail' | 'history'>(
    route.action === 'history' ? 'history' : 'detail'
  );

  const [modalPending, setModalPending] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalFieldErrors, setModalFieldErrors] = useState<Record<string, string>>({});

  // 1. Load initial Buildings and Areas
  useEffect(() => {
    let isMounted = true;
    Promise.all([getAreas(), getBuildings()])
      .then(([areasRes, buildingsRes]) => {
        if (!isMounted) return;
        setAreas(areasRes);
        setBuildings(buildingsRes);
        if (!selectedBuildingId && buildingsRes.length > 0) {
          setOverviewLoading(true);
          setSelectedBuildingId(buildingsRes[0].id);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        if (err instanceof PropertyApiError && err.status === 401) {
          onSessionExpired();
          return;
        }
        setBanner({ kind: 'error', message: 'Không thể tải danh sách tòa nhà' });
      });

    return () => {
      isMounted = false;
    };
  }, [onSessionExpired, selectedBuildingId, setBanner]);

  // An initial request may still be in flight when another tab changes the floor list.
  const requests = useRef({ floors: 0, overview: 0 });
  const loadFloors = useCallback((buildingId: string) => {
    const request = ++requests.current.floors;
    return getFloors(buildingId).then(list => {
      if (request !== requests.current.floors) return;
      setFloors(list);
      setFloorRetry(false);
      return list;
    }).catch((err: unknown) => {
      if (request !== requests.current.floors) return;
      if (err instanceof PropertyApiError && err.status === 401) onSessionExpired();
      else setFloorRetry(true);
    });
  }, [onSessionExpired]);

  useEffect(() => {
    const active = requests.current;
    if (selectedBuildingId) void loadFloors(selectedBuildingId);
    return () => { active.floors++; };
  }, [selectedBuildingId, loadFloors]);

  const loadOverview = useCallback((buildingId: string) => {
    const request = ++requests.current.overview;
    return getBuildingOverview(buildingId).then(data => {
      if (request === requests.current.overview) setOverview(data);
    }).catch((err: unknown) => {
      if (request !== requests.current.overview) return;
      if (err instanceof PropertyApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      setBanner({ kind: 'error', message: err instanceof Error ? err.message : 'Lỗi khi tải sơ đồ tầng' });
    }).finally(() => {
      if (request === requests.current.overview) setOverviewLoading(false);
    });
  }, [onSessionExpired, setBanner]);

  useEffect(() => {
    const active = requests.current;
    if (viewMode === 'matrix' && selectedBuildingId) void loadOverview(selectedBuildingId);
    return () => { active.overview++; };
  }, [viewMode, selectedBuildingId, loadOverview]);

  // 4. Load Search Table Results
  const executeSearch = useCallback(async (params: RoomFilterParams) => {
    setSearchLoading(true);
    try {
      const results = await searchRooms(params);
      setSearchResults(results);
    } catch (err) {
      if (err instanceof PropertyApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      setBanner({ kind: 'error', message: err instanceof Error ? err.message : 'Lỗi khi tra cứu danh sách phòng' });
    } finally {
      setSearchLoading(false);
    }
  }, [onSessionExpired, setBanner]);

  useEffect(() => {
    if (viewMode !== 'table') return;
    if (
      filterParams.keyword === appliedFilterParams.keyword &&
      filterParams.areaId === appliedFilterParams.areaId &&
      filterParams.buildingId === appliedFilterParams.buildingId &&
      filterParams.floorId === appliedFilterParams.floorId &&
      filterParams.status === appliedFilterParams.status
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      setAppliedFilterParams(filterParams);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [viewMode, filterParams, appliedFilterParams]);

  useEffect(() => {
    if (viewMode !== 'table') return;
    let active = true;
    searchRooms(appliedFilterParams)
      .then((data) => { if (active) setSearchResults(data); })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof PropertyApiError && err.status === 401) {
          onSessionExpired();
          return;
        }
        setBanner({ kind: 'error', message: err instanceof Error ? err.message : 'Lỗi khi tra cứu danh sách phòng' });
      })
      .finally(() => { if (active) setSearchLoading(false); });
    return () => { active = false; };
  }, [viewMode, appliedFilterParams, onSessionExpired, setBanner]);

  // Change view mode
  const handleSwitchView = (mode: 'matrix' | 'table') => {
    if (mode === viewMode) return;
    if (mode === 'matrix') setOverviewLoading(Boolean(selectedBuildingId));
    else setSearchLoading(true);
    setViewMode(mode);
    onNavigate(`/rooms?view=${mode}${selectedBuildingId ? `&buildingId=${selectedBuildingId}` : ''}`);
  };

  // Change selected building in Matrix
  const handleSelectBuilding = (bId: string) => {
    if (bId === selectedBuildingId) return;
    setOverviewLoading(Boolean(bId));
    setOverview(null);
    setFloors([]);
    setSelectedBuildingId(bId);
    onNavigate(`/rooms?view=matrix&buildingId=${bId}`);
  };

  // ==========================================
  // Floor Handlers (UC13, UC14)
  // ==========================================
  const handleOpenAddFloor = () => {
    setSelectedFloor(null);
    setFloorRecovery(undefined);
    setFloorModalError(null);
    setFloorModalFieldErrors({});
    setFloorModalOpen(true);
  };

  const handleOpenEditFloor = (floor: Floor) => {
    setSelectedFloor(floor);
    setFloorRecovery(undefined);
    setFloorModalError(null);
    setFloorModalFieldErrors({});
    setFloorModalOpen(true);
  };

  const checkFloorSave = async () => {
    if (floorRecovery?.state !== 'check' || floorModalPending) return;
    const buildingId = selectedFloor?.buildingId || selectedBuildingId;
    const { input } = floorRecovery;
    setFloorModalPending(true);
    setFloorModalError('Đang kiểm tra danh sách tầng…');
    try {
      const list = await getFloors(buildingId);
      if (!Array.isArray(list)) throw new Error();
      if (buildingId === selectedBuildingId) {
        requests.current.floors++;
        setFloors(list);
        setFloorRetry(false);
        if (viewMode === 'matrix') void loadOverview(buildingId);
      }
      const current = list.find(item => selectedFloor ? item.id === selectedFloor.id : item.level === input.level);
      if (current && current.name === input.name && current.level === input.level) {
        setFloorRecovery({ state: 'matched', floor: current });
        setFloorModalError('Đã tìm thấy “' + current.name + '” (cấp ' + current.level + ') với đúng thông tin đã nhập. Bạn không cần lưu lại.');
      } else if (selectedFloor && (!current || current.name !== selectedFloor.name || current.level !== selectedFloor.level)) {
        setFloorRecovery({ state: 'blocked' });
        setFloorModalError('Tầng đã bị xóa hoặc thay đổi. Hãy đóng biểu mẫu và kiểm tra lại sơ đồ tầng.');
      } else if (list.some(item => item.level === input.level && item.id !== selectedFloor?.id)) {
        setFloorRecovery(undefined);
        setFloorModalError(null);
        setFloorModalFieldErrors({ level: 'Cấp tầng đã tồn tại trong tòa nhà này' });
      } else {
        setFloorRecovery({ state: 'retry' });
        setFloorModalError('Chưa thấy thay đổi trong danh sách tầng. Bạn có thể thử lưu lại.');
      }
    } catch (err) {
      if (err instanceof PropertyApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      setFloorModalError('Chưa kiểm tra được kết quả lưu. Hãy kiểm tra kết nối và thử lại.');
    } finally {
      setFloorModalPending(false);
    }
  };

  const acceptCheckedFloor = () => {
    if (floorRecovery?.state !== 'matched') return;
    const saved = floorRecovery.floor;
    if (roomModalOpen && !selectedRoomDetail) {
      setPreselectedFloorId(saved.id);
      setModalFieldErrors({});
    }
    setSelectedRoomDetail(prev => prev?.floorId === saved.id
      ? { ...prev, floorName: saved.name, floorLevel: saved.level } : prev);
    setFloorModalOpen(false);
  };

  const handleSubmitFloor = async (input: CreateFloorInput | UpdateFloorInput) => {
    const targetBuildingId = selectedFloor?.buildingId || selectedBuildingId;
    if (!targetBuildingId || floorModalPending || (floorRecovery && floorRecovery.state !== 'retry')) return;
    setFloorRecovery(undefined);
    setFloorModalPending(true);
    setFloorModalError(null);
    setFloorModalFieldErrors({});
    try {
      let createdFloorId: string | null = null;
      if (selectedFloor) {
        const updatedFloor = await updateFloor(targetBuildingId, selectedFloor.id, input as UpdateFloorInput);
        setBanner({ kind: 'success', message: 'Cập nhật tầng thành công' });
        setSelectedRoomDetail((prev) =>
          prev && prev.floorId === selectedFloor.id
            ? {
                ...prev,
                floorName: updatedFloor?.name ?? input.name,
                floorLevel: updatedFloor?.level ?? input.level,
              }
            : prev
        );
      } else {
        const createdFloor = await createFloor(targetBuildingId, input as CreateFloorInput);
        createdFloorId = createdFloor?.id ?? null;
        setBanner({ kind: 'success', message: 'Thêm tầng thành công' });
      }
      if (selectedBuildingId && targetBuildingId === selectedBuildingId) {
        await Promise.all([loadFloors(selectedBuildingId), loadOverview(selectedBuildingId)]);
      }
      if (createdFloorId && roomModalOpen && !selectedRoomDetail) {
        setPreselectedFloorId(createdFloorId);
        setModalFieldErrors({});
      }
      setFloorModalOpen(false);
    } catch (err) {
      if (err instanceof PropertyApiError) {
        if (err.status === 401) {
          onSessionExpired();
          return;
        }
        if (err.status === 404 && err.fieldErrors.floorId && selectedFloor) {
          setFloorModalOpen(false);
          if (roomModalOpen && !selectedRoomDetail) {
            await recoverFloor();
          } else {
            setBanner({ kind: 'error', message: 'Tầng này không còn tồn tại.' });
            await refreshMatrix(targetBuildingId, selectedFloor.id);
          }
          return;
        }
        if (err.outcomeUnknown) {
          setFloorRecovery({ state: 'check', input });
          setFloorModalError('Chưa thể xác nhận kết quả lưu. Hãy kiểm tra danh sách tầng trước khi thử lại.');
          return;
        }
        if (err.status === 0 || err.status >= 500) setFloorRecovery({ state: 'retry' });
        setFloorModalError(err.message);
        setFloorModalFieldErrors(err.fieldErrors);
        if (err.status === 404) {
          void getBuildings().then(setBuildings).catch(() => undefined);
        }
      } else {
        setFloorModalError('Lỗi khi lưu thông tin tầng. Vui lòng thử lại sau');
      }
    } finally {
      setFloorModalPending(false);
    }
  };

  // ==========================================
  // Room Handlers (UC13, UC14, UC15)
  // ==========================================
  const handleOpenAddRoom = (floorId?: string) => {
    setBuildingUnavailable(false);
    setSelectedRoomDetail(null);
    setPreselectedFloorId(floorId ?? null);
    setModalError(null);
    setModalFieldErrors({});
    setRoomModalOpen(true);
  };

  const handleSelectRoomAction = async (roomId: string, action: 'detail' | 'history' | 'edit') => {
    if (action === 'detail' || action === 'history') {
      setDrawerRoomId(roomId);
      setDrawerInitialTab(action === 'history' ? 'history' : 'detail');
      setDrawerOpen(true);
    } else if (action === 'edit') {
      try {
        const detail = await getRoomDetail(roomId, selectedBuildingId || undefined);
        setSelectedRoomDetail(detail);
        setPreselectedFloorId(null);
        setModalError(null);
        setModalFieldErrors({});
        setRoomModalOpen(true);
      } catch (err) {
        if (err instanceof PropertyApiError && err.status === 401) {
          onSessionExpired();
          return;
        }
        setBanner({ kind: 'error', message: 'Không thể tải thông tin phòng để chỉnh sửa' });
      }
    }
  };

  const handleSubmitRoom = async (input: CreateRoomInput | UpdateRoomInput) => {
    setModalPending(true);
    setModalError(null);
    setModalFieldErrors({});
    try {
      if (selectedRoomDetail) {
        // UC14 Cập nhật phòng
        await updateRoom(selectedRoomDetail.id, input as UpdateRoomInput, selectedRoomDetail.buildingId);
        setBanner({ kind: 'success', message: 'Cập nhật phòng thành công' });
      } else {
        // UC13 Khai báo phòng
        const createInput = input as CreateRoomInput;
        await createRoom(selectedBuildingId, createInput);
        setBanner({ kind: 'success', message: 'Khai báo phòng thành công' });
      }
      setRoomModalOpen(false);

      if (viewMode === 'matrix' && selectedBuildingId) {
        await loadOverview(selectedBuildingId);
      } else if (viewMode === 'table') {
        await executeSearch(filterParams);
      }
    } catch (err) {
      if (err instanceof PropertyApiError) {
        if (err.status === 401) {
          onSessionExpired();
          return;
        }
        if (!selectedRoomDetail && err.status === 404) {
          if (err.fieldErrors.floorId) {
            await recoverFloor();
            return;
          }
          setBuildingUnavailable(true);
        }
        setModalError(err.message);
        setModalFieldErrors(err.fieldErrors);
        if (err.status === 404) {
          void getBuildings().then(setBuildings).catch(() => undefined);
        }
      } else {
        setModalError('Lỗi khi lưu phòng. Vui lòng thử lại sau');
      }
    } finally {
      setModalPending(false);
    }
  };

  async function refreshMatrix(buildingId: string, removedId?: string) {
    if (removedId) {
      setFloors(old => old.filter(f => f.id !== removedId));
      setOverview(old => old && { ...old, floors: old.floors.filter(f => f.floorId !== removedId) });
      setFilterParams(old => old.floorId === removedId ? { ...old, floorId: undefined } : old);
      setAppliedFilterParams(old => old.floorId === removedId ? { ...old, floorId: undefined } : old);
    }
    await Promise.all([loadFloors(buildingId), loadOverview(buildingId)]);
  }

  async function confirmDeleteFloor() {
    if (!deletingFloor || deletePending) return;
    const { buildingId, id, name } = deletingFloor;
    setDeletePending(true);
    try {
      await deleteFloor(buildingId, id);
      setBanner({ kind: 'success', message: 'Đã xóa ' + name + '.' });
      await refreshMatrix(buildingId, id);
    } catch (err) {
      if (err instanceof PropertyApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      const missing = err instanceof PropertyApiError && err.status === 404 && err.fieldErrors.floorId;
      setBanner({ kind: 'error', message: missing ? 'Tầng này không còn tồn tại.' :
        err instanceof Error ? err.message : 'Không thể xóa tầng. Vui lòng thử lại.' });
      if (err instanceof PropertyApiError && err.status === 404 && !missing) {
        void getBuildings().then(setBuildings).catch(() => undefined);
      }
      await refreshMatrix(buildingId, missing ? id : undefined);
    } finally {
      setDeletePending(false);
      setDeletingFloor(null);
    }
  }

  async function recoverFloor() {
    setModalPending(true);
    setPreselectedFloorId('');
    setFloorRetry(false);
    setModalError(null);
    setModalFieldErrors({ floorId: 'Tầng được chọn không hợp lệ. Đang tải lại danh sách tầng…' });
    try {
      const updated = await loadFloors(selectedBuildingId);
      if (!updated) {
        setModalFieldErrors({});
        return;
      }
      setModalFieldErrors({ floorId: updated.length
        ? 'Tầng được chọn không hợp lệ. Danh sách tầng đã được cập nhật. Vui lòng chọn tầng khác để tiếp tục.'
        : 'Tầng được chọn không hợp lệ.' });
      if (viewMode === 'matrix') void loadOverview(selectedBuildingId);
    } finally {
      setModalPending(false);
    }
  }

  const selectedBuildingObj = buildings.find((b) => b.id === selectedBuildingId);
  const isBuildingInactive = Boolean(selectedBuildingObj && !selectedBuildingObj.active);

  return (
    <section className="rooms-page" aria-labelledby="rooms-title">
      <header className="prop-page-heading">
        <div>
          <h1 id="rooms-title">Quản lý Mặt bằng &amp; Phòng</h1>
          <p>Theo dõi trực quan sơ đồ tầng, khai báo phòng mới và tra cứu đa tiêu chí</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          {selectedBuildingId && (
            <button
              type="button"
              className="prop-btn prop-btn--outline"
              onClick={handleOpenAddFloor}
              disabled={isBuildingInactive}
              title={isBuildingInactive ? 'Tòa nhà đang ngừng hoạt động' : undefined}
            >
              + Thêm tầng
            </button>
          )}
          <button
            type="button"
            className="prop-btn prop-btn--primary"
            onClick={() => handleOpenAddRoom()}
            disabled={!selectedBuildingId || isBuildingInactive}
            title={isBuildingInactive ? 'Tòa nhà đang ngừng hoạt động' : undefined}
          >
            + Khai báo phòng
          </button>
        </div>
      </header>

      {/* View Switcher and Building Picker */}
      <div className="prop-toolbar rooms-toolbar">
        <div className="prop-toolbar-group">
          {viewMode === 'matrix' && (
            <div className="rooms-building-picker">
              <label htmlFor="select-building" className="rooms-building-label">
                Tòa nhà:
              </label>
              <select
                id="select-building"
                className="prop-select rooms-building-select"
                value={selectedBuildingId}
                onChange={(e) => handleSelectBuilding(e.target.value)}
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.areaName}){!b.active ? ' — Ngừng hoạt động' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="prop-segmented">
          <button
            type="button"
            className={`prop-segmented-btn ${viewMode === 'matrix' ? 'is-active' : ''}`}
            onClick={() => handleSwitchView('matrix')}
          >
            Sơ đồ tầng
          </button>
          <button
            type="button"
            className={`prop-segmented-btn ${viewMode === 'table' ? 'is-active' : ''}`}
            onClick={() => handleSwitchView('table')}
          >
            Danh sách tra cứu
          </button>
        </div>
      </div>

      {/* Floating Toast Notification */}
      <PropertyToast notice={banner} onDismiss={handleDismissBanner} />

      {viewMode === 'matrix' && isBuildingInactive && (
        <div className="prop-banner prop-banner--error" role="status" style={{ marginBottom: 'var(--space-md)' }}>
          <span>Tòa nhà đang ngừng hoạt động — bạn chỉ có thể xem sơ đồ hiện có, không thể thêm tầng hoặc khai báo phòng mới.</span>
        </div>
      )}

      {/* VIEW 1: SƠ ĐỒ MA TRẬN TẦNG (UC15 Luồng A) */}
      {viewMode === 'matrix' && (
        <BuildingOverviewMatrix
          overview={overview}
          loading={overviewLoading}
          onDeleteFloor={setDeletingFloor}
          readOnly={isBuildingInactive}
          onOpenAddFloor={handleOpenAddFloor}
          onOpenEditFloor={handleOpenEditFloor}
          onOpenAddRoom={handleOpenAddRoom}
          onSelectRoom={handleSelectRoomAction}
        />
      )}

      {/* VIEW 2: BẢNG TRA CỨU ĐA TIÊU CHÍ (UC15 Luồng chính) */}
      {viewMode === 'table' && (
        <RoomSearchTable
          rooms={searchResults}
          loading={searchLoading}
          areas={areas}
          buildings={buildings}
          floors={floors}
          filterParams={filterParams}
          onFilterChange={(params) => {
            const onlyKeywordChanged =
              params.areaId === filterParams.areaId &&
              params.buildingId === filterParams.buildingId &&
              params.floorId === filterParams.floorId &&
              params.status === filterParams.status &&
              params.keyword !== filterParams.keyword;
            setFilterParams(params);
            if (!onlyKeywordChanged) {
              setSearchLoading(true);
              setAppliedFilterParams(params);
            }
          }}
          onApplyFilter={() => {
            setAppliedFilterParams(filterParams);
            void executeSearch(filterParams);
          }}
          onResetFilter={() => {
            const emptyParams = {};
            setSearchLoading(true);
            setFilterParams(emptyParams);
            setAppliedFilterParams(emptyParams);
          }}
          onSelectRoom={handleSelectRoomAction}
          onConfigurePaymentPolicy={(roomId) => {
            const returnTo = roomsUrl({
              ...filterParams, view: 'table', buildingId: filterParams.buildingId,
              roomId,
            });
            window.history.replaceState(window.history.state, '', returnTo);
            onNavigate(paymentPolicyUrl(roomId, returnTo));
          }}
        />
      )}

      {/* Modal Thêm / Sửa Tầng (UC13) */}
      <FloorModal
        isOpen={floorModalOpen}
        recovery={floorRecovery?.state}
        onCheck={checkFloorSave}
        onAccept={acceptCheckedFloor}
        buildingId={selectedBuildingId}
        floor={selectedFloor}
        isPending={floorModalPending}
        error={floorModalError}
        fieldErrors={floorModalFieldErrors}
        onClose={() => {
          setFloorModalOpen(false);
          setFloorModalError(null);
          setFloorModalFieldErrors({});
        }}
        onFieldChange={(field) => {
          setFloorRecovery(undefined);
          setFloorModalError(null);
          if (floorModalFieldErrors[field]) {
            setFloorModalFieldErrors(previous => {
              const next = { ...previous };
              delete next[field];
              return next;
            });
          }
        }}
        onSubmit={handleSubmitFloor}
      />

      {/* Modal Khai báo / Cập nhật Phòng (UC13, UC14) */}
      {deletingFloor && <PropertyDialog labelledBy="floor-delete-title" pending={deletePending}
        onClose={() => setDeletingFloor(null)}>
        <div className="prop-dialog-header">
          <h2 className="floor-delete-copy" id="floor-delete-title">Xóa {deletingFloor.name}?</h2>
        </div>
        <div className="prop-dialog-body floor-delete-copy">
          <strong>{selectedBuildingObj?.name} · {deletingFloor.name} · 0 phòng</strong>
          <p>Tầng này sẽ bị xóa khỏi sơ đồ tòa nhà. Bạn không thể hoàn tác thao tác này.</p>
        </div>
        <div className="prop-dialog-footer">
          <button type="button" className="prop-btn" disabled={deletePending} onClick={() => setDeletingFloor(null)}>Hủy</button>
          <button type="button" className="prop-btn prop-btn--danger" disabled={deletePending}
            onClick={confirmDeleteFloor}>{deletePending ? 'Đang xóa…' : 'Xóa tầng'}</button>
        </div>
      </PropertyDialog>}

      <RoomModal
        onRetryFloors={floorRetry && !selectedRoomDetail ? recoverFloor : undefined}
        buildingUnavailable={!selectedRoomDetail && (buildingUnavailable || isBuildingInactive)}
        onSelectFloor={() => setModalFieldErrors(previous => {
          const next = { ...previous };
          delete next.floorId;
          return next;
        })}
        isOpen={roomModalOpen}
        buildingId={selectedBuildingId}
        buildingName={selectedBuildingObj?.name}
        floors={floors}
        defaultFloorId={preselectedFloorId ?? undefined}
        roomDetail={selectedRoomDetail}
        isPending={modalPending}
        error={modalError}
        fieldErrors={floorRetry && !selectedRoomDetail
          ? { ...modalFieldErrors, floorId: 'Không tải được danh sách tầng. Vui lòng thử lại.' }
          : modalFieldErrors}
        onClose={() => {
          setRoomModalOpen(false);
          setPreselectedFloorId(null);
        }}
        onSubmit={handleSubmitRoom}
        onOpenAddFloor={handleOpenAddFloor}
        onOpenEditFloor={handleOpenEditFloor}
      />

      {/* Drawer Chi tiết & Lịch sử Phòng (UC15) */}
      <RoomDetailDrawer
        isOpen={drawerOpen}
        roomId={drawerRoomId}
        buildingId={viewMode === 'matrix' ? selectedBuildingId : undefined}
        initialTab={drawerInitialTab}
        onClose={() => {
          setDrawerOpen(false);
          setDrawerRoomId(null);
        }}
        onEditRoom={(room) => {
          setSelectedRoomDetail(room);
          setModalError(null);
          setModalFieldErrors({});
          setRoomModalOpen(true);
        }}
        onConfigureServices={(room) => {
          const returnTo = roomsUrl({
            ...filterParams, view: viewMode, buildingId: viewMode === 'matrix' ? selectedBuildingId : filterParams.buildingId,
            roomId: room.id, action: 'detail',
          });
          // Serialize the current selection before leaving so native Back also restores it.
          window.history.replaceState(window.history.state, '', returnTo);
          onNavigate(roomServicesUrl(room.id, returnTo));
        }}
        onConfigurePaymentPolicy={(room) => {
          const returnTo = roomsUrl({
            ...filterParams, view: viewMode, buildingId: viewMode === 'matrix' ? selectedBuildingId : filterParams.buildingId,
            roomId: room.id, action: 'detail',
          });
          window.history.replaceState(window.history.state, '', returnTo);
          onNavigate(paymentPolicyUrl(room.id, returnTo));
        }}
        onSessionExpired={onSessionExpired}
      />
    </section>
  );
};

