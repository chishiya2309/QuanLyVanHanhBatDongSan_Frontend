import { listRooms, matchesRoom, statusLabels } from './roomList';
import { useBuildingFloorSync } from '../../hooks/useBuildingFloorSync';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import type {
  Area,
  Building,
  Floor,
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
  createFloor,
  updateFloor,
  deleteFloor,
  createRoom,
  getRoomDetail,
  updateRoom,
  searchRooms,
  PropertyApiError,
} from '../../services/propertiesApi';
import { BuildingOverviewMatrix } from './BuildingOverviewMatrix';
import { RoomSearchTable } from './RoomSearchTable';
import { PropertyDialog } from './PropertyDialog';
import { FloorModal } from './FloorModal';
import { RoomModal } from './RoomModal';
import { RoomDetailDrawer } from './RoomDetailDrawer';
import { PropertyToast, type PropertyToastNotice } from './PropertyToast';
import { QuickSetupWizardModal } from './QuickSetupWizardModal';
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
  // Search Results (for Table View)
  const [searchResults, setSearchResults] = useState<RoomSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(route.view === 'table');
  const [filterParams, setFilterParams] = useState<RoomFilterParams>({
    buildingId: route.buildingId || undefined,
    floorId: route.floorId || undefined,
    keyword: route.keyword,
    areaId: route.areaId,
    status: route.status, page: route.page, size: route.size, sort: route.sort,
  });
  const [keyword, setKeyword] = useState(route.keyword ?? '');
  const [target, setTarget] = useState<string>();
  const [savedCode, setSavedCode] = useState<string>();
  const [continueCount, setContinueCount] = useState(0);
  const sortedRooms = React.useMemo(() => listRooms(searchResults, filterParams), [searchResults, filterParams]);

  useEffect(() => {
    if (!target) return;
    const timer = window.setTimeout(() => setTarget(undefined), 4500);
    return () => window.clearTimeout(timer);
  }, [target]);

  // Banners & Notifications
  const noticeSeqRef = useRef(0);
  const [banner, setBannerState] = useState<PropertyToastNotice | null>(null);
  const setBanner = useCallback((next: Omit<PropertyToastNotice, 'id'> | null) => {
    if (!next) {
      setBannerState(null);
      return;
    }
    noticeSeqRef.current += 1;
    setBannerState({ id: noticeSeqRef.current, ...next });
  }, []);
  const handleDismissBanner = useCallback(() => setBannerState(null), []);

  // Modals & Drawers
  const [quickSetupOpen, setQuickSetupOpen] = useState(false);
  const [deletingFloor, setDeletingFloor] = useState<Floor | null>(null);
  const [deletePending, setDeletePending] = useState(false);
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
  const [drawerInitialTab, setDrawerInitialTab] = useState<'detail' | 'history' | 'tenancy'>(
    route.action === 'history' ? 'history' : 'detail'
  );

  const [modalPending, setModalPending] = useState(false);
  const duplicateCodeMessage = 'Mã phòng đã tồn tại trong tầng này. Vui lòng nhập mã khác hoặc chọn tầng khác.';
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
        if (viewMode === 'matrix' && !selectedBuildingId && buildingsRes.length > 0) {
          const first = buildingsRes.find(b => !filterParams.areaId || b.areaId === filterParams.areaId);
          if (first) setSelectedBuildingId(first.id);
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
  }, [onSessionExpired, selectedBuildingId, setBanner, viewMode, filterParams.areaId]);

  const searchSeq = useRef(0);

  // 4. Load Search Table Results
  const executeSearch = useCallback(async (params: RoomFilterParams, signal?: AbortSignal) => {
    const sequence = ++searchSeq.current;
    const current = () => !signal?.aborted && sequence === searchSeq.current;
    return searchRooms({areaId: params.areaId, buildingId: params.buildingId}).then(results => {
      if (current()) {
        setSearchResults(results);
        return results;
      }
    }).catch((err: unknown) => {
      if (!current()) return;
      setSearchResults([]);
      if (err instanceof PropertyApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      setBanner({ kind: 'error', message: err instanceof Error ? err.message : 'Lỗi khi tra cứu danh sách phòng' });
    }).finally(() => {
      if (current()) setSearchLoading(false);
    });
  }, [onSessionExpired, setBanner]);

  useEffect(() => {
    if (keyword === (filterParams.keyword ?? '')) return;
    const timer = window.setTimeout(() => setFilterParams(old => ({...old, keyword, page:1})), 300);
    return () => window.clearTimeout(timer);
  }, [keyword, filterParams.keyword]);

  useEffect(() => {
    if (viewMode !== 'table') return;
    const controller = new AbortController();
    void executeSearch({buildingId: selectedBuildingId || undefined, areaId: filterParams.areaId}, controller.signal);
    return () => controller.abort();
  }, [viewMode, selectedBuildingId, filterParams.areaId, executeSearch]);

  const currentUrl = roomsUrl({...filterParams, buildingId: selectedBuildingId, view:viewMode});
  useEffect(() => {
    if (/^\/rooms\/?$/.test(location.pathname) && !roomModalOpen && !drawerOpen)
      window.history.replaceState(window.history.state, '', currentUrl);
  }, [currentUrl, roomModalOpen, drawerOpen]);

  const syncId = roomModalOpen && selectedRoomDetail ? selectedRoomDetail.buildingId : selectedBuildingId;
  const { floors, overview, loading: overviewLoading, failed: floorRetry, checking, refresh, verify } =
    useBuildingFloorSync(syncId, viewMode === 'matrix', onSessionExpired, () => {
      void getBuildings().then(setBuildings).catch(() => undefined);
      if (viewMode === 'table') void executeSearch({...filterParams, buildingId: selectedBuildingId || undefined});
    });

  const updateFilters = (params: RoomFilterParams) => {
    const scopeChanged = params.buildingId !== filterParams.buildingId || params.areaId !== filterParams.areaId;
    if (scopeChanged && viewMode === 'table') {
      setBanner(null);
      setSearchLoading(true);
      setSelectedBuildingId(params.buildingId ?? '');
    }
    const resetPage = scopeChanged || params.floorId !== filterParams.floorId || params.status !== filterParams.status;
    setFilterParams(resetPage ? {...params, page:1} : params);
  };
  const resetFilters = () => {
    setKeyword('');
    updateFilters(viewMode === 'table' ? {} : {buildingId:selectedBuildingId});
  };
  const handleSwitchView = (mode: 'matrix' | 'table') => {
    if (mode === viewMode) return;
    const next = {...filterParams, keyword, buildingId: selectedBuildingId || undefined};
    if (mode === 'table') setSearchLoading(true);
    setFilterParams(next);
    setViewMode(mode);
    onNavigate(roomsUrl({...next, view:mode}));
  };
  const handleSelectBuilding = (id: string) => {
    setBanner(null);
    if (id === selectedBuildingId) return;
    const next = {...filterParams, keyword, buildingId:id, areaId:undefined, floorId:undefined, page:1};
    setSelectedBuildingId(id);
    setFilterParams(next);
    onNavigate(roomsUrl({...next, view:'matrix'}));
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
    void verify();
    setSelectedFloor(floor);
    setFloorRecovery(undefined);
    setFloorModalError(null);
    setFloorModalFieldErrors({});
    setFloorModalOpen(true);
  };

  const checkFloorSave = async () => {
    if (floorRecovery?.state !== 'check' || floorModalPending) return;
    const { input } = floorRecovery;
    setFloorModalPending(true);
    setFloorModalError('Đang kiểm tra danh sách tầng…');
    try {
      const list = (await refresh(true))?.floors;
      if (!list) throw new Error();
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
        const updatedFloor = await updateFloor(targetBuildingId, selectedFloor.id, { ...input, version: selectedFloor.version });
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
      if (targetBuildingId === syncId) await refresh(true);
      if (viewMode === 'table') await executeSearch({...filterParams, buildingId: selectedBuildingId || undefined});
      if (createdFloorId && roomModalOpen && !selectedRoomDetail) {
        setPreselectedFloorId(createdFloorId);
        setModalFieldErrors({});
      }
      if (!roomModalOpen && viewMode === 'matrix' && (selectedFloor || createdFloorId))
        setTarget('floor-' + (selectedFloor?.id ?? createdFloorId));
      setFloorModalOpen(false);
    } catch (err) {
      if (err instanceof PropertyApiError) {
        if (err.status === 401) {
          onSessionExpired();
          return;
        }
        if (err.code === 'FLOOR_VERSION_CONFLICT') {
          setFloorModalError(err.message);
          await refresh(true);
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
    void verify();
    setBuildingUnavailable(false);
    setSelectedRoomDetail(null);
    setSavedCode(undefined);
    setPreselectedFloorId(floorId ?? filterParams.floorId ?? null);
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

  const handleSubmitRoom = async (input: CreateRoomInput | UpdateRoomInput, again = false) => {
    setModalPending(true);
    setModalError(null);
    setModalFieldErrors({});
    try {
      let savedId = selectedRoomDetail?.id;
      if (selectedRoomDetail) {
        // UC14 Cập nhật phòng
        await updateRoom(selectedRoomDetail.id, input as UpdateRoomInput, selectedRoomDetail.buildingId);
        setBanner({ kind: 'success', message: 'Cập nhật phòng thành công' });
      } else {
        // UC13 Khai báo phòng
        const createInput = input as CreateRoomInput;
        const saved = await createRoom(selectedBuildingId, createInput);
        savedId = saved?.id;
        const floorName = floors.find(f => f.id === createInput.floorId)?.name;
        if (again) {
          setSavedCode(createInput.code);
          setContinueCount(n => n + 1);
        } else {
          const hidden = (filterParams.floorId && filterParams.floorId !== createInput.floorId) ||
            !matchesRoom({...createInput, id:savedId, status:'VACANT', isMaintenance:false}, filterParams);
          setBanner({
            kind:'success',
            message: 'Đã thêm phòng ' + createInput.code + (floorName ? ' vào ' + floorName : '') + '.'
              + (hidden ? ' Phòng nằm ngoài bộ lọc hiện tại.' : ''),
            action: savedId ? {label:'Xem phòng', run: () => {
              setDrawerRoomId(saved.id);
              setDrawerInitialTab('detail');
              setDrawerOpen(true);
            }} : undefined,
          });
        }
      }
      if (!again) setRoomModalOpen(false);
      if (viewMode === 'matrix') {
        await refresh(true);
      } else {
        const rows = await executeSearch(filterParams);
        if (rows && savedId && !again) {
          const index = listRooms(rows, filterParams).findIndex(room => room.id === savedId);
          if (index >= 0) setFilterParams(old => ({...old, page:1 + Math.floor(index / (old.size || 20))}));
        }
      }
      if (savedId && !again) setTarget('room-' + savedId);
    } catch (err) {
      if (err instanceof PropertyApiError) {
        if (err.status === 401) {
          onSessionExpired();
          return;
        }
        if (err.code === 'FLOOR_LEVEL_CHANGED') {
          await refresh(true);
          return;
        }
        if (!selectedRoomDetail && err.status === 404) {
          if (err.fieldErrors.floorId) {
            await recoverFloor();
            return;
          }
          setBuildingUnavailable(true);
        }
        if (err.code === 'ROOM_CODE_DUPLICATE' ||
            (err.status === 409 && err.message === 'Mã phòng đã tồn tại trong tầng này')) {
          setModalFieldErrors({
            ...err.fieldErrors,
            code: selectedRoomDetail ? 'Mã phòng đã tồn tại trong tầng này. Vui lòng nhập mã khác.' : duplicateCodeMessage,
          });
          return;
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
      setFilterParams(old => old.floorId === removedId ? { ...old, floorId: undefined } : old);
    }
    if (buildingId === syncId) await refresh(true);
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
    setModalError(null);
    setModalFieldErrors({ floorId: 'Tầng được chọn không hợp lệ. Đang tải lại danh sách tầng…' });
    try {
      const updated = (await refresh(true))?.floors;
      if (!updated) {
        setModalFieldErrors({});
        return;
      }
      setModalFieldErrors({ floorId: updated.length
        ? 'Tầng được chọn không hợp lệ. Danh sách tầng đã được cập nhật. Vui lòng chọn tầng khác để tiếp tục.'
        : 'Tầng được chọn không hợp lệ.' });
    } finally {
      setModalPending(false);
    }
  }

  const selectedBuildingObj = buildings.find((b) => b.id === selectedBuildingId);
  const isBuildingInactive = overview?.active === false || Boolean(selectedBuildingObj && !selectedBuildingObj.active);
  const latestFloor = selectedFloor && floors.find(item => item.id === selectedFloor.id);
  const stale = selectedFloor && !overviewLoading && !floorRetry && latestFloor?.version !== selectedFloor.version;
  const scrollReady = viewMode === 'matrix' ? !!overview : !searchLoading;
  const restored = useRef(false);
  React.useLayoutEffect(() => {
    if (!scrollReady || restored.current) return;
    restored.current = true;
    const saved = window.history.state?.roomScroll;
    if (saved?.url !== currentUrl) return;
    const canvas = document.querySelector('.dash-canvas');
    if (canvas) canvas.scrollTop = saved.canvas;
    if (saved.top) window.scrollTo(0, saved.top);
  }, [scrollReady, currentUrl]);

  useEffect(() => {
    const canvas = document.querySelector('.dash-canvas');
    let frame = 0;
    const remember = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!/^\/rooms\/?$/.test(location.pathname)) return;
        const roomScroll = {url: currentUrl, top: window.scrollY, canvas: canvas?.scrollTop ?? 0};
        history.replaceState({...history.state, roomScroll}, '');
      });
    };
    window.addEventListener('scroll', remember);
    canvas?.addEventListener('scroll', remember);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', remember);
      canvas?.removeEventListener('scroll', remember);
    };
  }, [currentUrl]);

  const retry = () => { void verify(); };

  return (
    <section className="rooms-page" aria-labelledby="rooms-title">
      <header className="prop-page-heading">
        <div>
          <h1 id="rooms-title">Quản lý Mặt bằng &amp; Phòng</h1>
          <p>Theo dõi trực quan sơ đồ tầng, khai báo phòng mới và tra cứu đa tiêu chí</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="prop-btn prop-btn--outline"
            onClick={() => setQuickSetupOpen(true)}
          >
            Tạo nhanh dãy phòng trọ
          </button>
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

      {floorRetry && !roomModalOpen && !floorModalOpen && <div role="alert" className="prop-banner prop-banner--error">
        Không tải được dữ liệu tầng mới nhất. <button type="button" className="prop-btn" onClick={retry}>Thử lại</button>
      </div>}
      {/* View Switcher and Building Picker */}
      <div className="prop-toolbar rooms-toolbar">
        <div className="prop-toolbar-group">
          {viewMode === 'table' && <strong>Tra cứu phòng</strong>}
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
                    {b.id === overview?.buildingId ? overview.buildingName : b.name} ({b.areaName}){!b.active ? ' — Ngừng hoạt động' : ''}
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

      <div className="room-find">
        <input type="search" className="prop-input" aria-label="Tìm mã hoặc tên phòng"
          placeholder="Tìm theo mã hoặc tên phòng..." value={keyword}
          onChange={e => setKeyword(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') updateFilters({...filterParams, keyword, page:1});
          }} />
        <select aria-label="Trạng thái phòng" className="prop-select" value={filterParams.status || ''}
          onChange={e => updateFilters({...filterParams, status:e.target.value || undefined})}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {(keyword || filterParams.status || filterParams.floorId || (viewMode === 'table' && (filterParams.areaId || selectedBuildingId))) &&
          <button className="prop-btn" onClick={resetFilters}>Xóa bộ lọc</button>}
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
          key={overview?.buildingId}
          filter={filterParams}
          target={target}
          onFloor={id => updateFilters({...filterParams, floorId:id})}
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
          rooms={sortedRooms}
          target={target}
          loading={searchLoading}
          areas={areas}
          buildings={buildings}
          floors={floors}
          filterParams={filterParams}
          onFilterChange={updateFilters}
          onTenancy={id => {
            setDrawerRoomId(id);
            setDrawerInitialTab('tenancy');
            setDrawerOpen(true);
          }}
          onServices={id => onNavigate(roomServicesUrl(id, currentUrl))}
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
        key={selectedFloor?.version}
        syncing={checking || overviewLoading}
        syncError={isBuildingInactive ? 'Tòa nhà hoặc khu vực đã ngừng hoạt động.'
          : floorRetry ? 'Không tải được dữ liệu tầng mới nhất.'
          : stale ? latestFloor ? 'Tầng đã thay đổi thành “' + latestFloor.name + '” (cấp ' + latestFloor.level + '). Tải lại để thay thế nội dung đang sửa.'
          : 'Tầng này đã bị xóa. Hãy đóng biểu mẫu để tiếp tục.' : undefined}
        onRefresh={floorRetry ? retry : stale && latestFloor ? () => {
          setSelectedFloor(latestFloor);
          setFloorModalError(null);
          setFloorModalFieldErrors({});
          setFloorRecovery(undefined);
        } : undefined}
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
        continueCount={continueCount}
        savedCode={savedCode}
        syncing={checking || overviewLoading}
        onRetryFloors={floorRetry ? retry : undefined}
        buildingUnavailable={!selectedRoomDetail && (buildingUnavailable || isBuildingInactive)}
        onFieldChange={field => {
          if (modalFieldErrors[field]) {
            setModalError(null);
            setModalFieldErrors(previous => {
              const next = { ...previous };
              delete next[field];
              return next;
            });
          }
        }}
        onSelectFloor={() => setModalFieldErrors(previous => {
          const next = { ...previous };
          delete next.floorId;
          if (next.code === duplicateCodeMessage) delete next.code;
          return next;
        })}
        isOpen={roomModalOpen}
        buildingId={selectedBuildingId}
        buildingName={overview?.buildingName ?? selectedRoomDetail?.buildingName ?? selectedBuildingObj?.name}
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

      <QuickSetupWizardModal
        open={quickSetupOpen}
        onClose={() => setQuickSetupOpen(false)}
        onSessionExpired={onSessionExpired}
        existingBuildings={buildings}
        defaultBuildingId={selectedBuildingId || undefined}
        onCompleted={(result) => {
          void getBuildings().then(setBuildings).catch(() => undefined);
          setViewMode('matrix');
          setSelectedBuildingId(result.buildingId);
          onNavigate(roomsUrl({ view: 'matrix', buildingId: result.buildingId }));
          setBanner({
            kind: 'success',
            message: `Đã tạo xong ${result.createdCount} phòng cho "${result.buildingName}".`,
          });
        }}
      />
    </section>
  );
};

