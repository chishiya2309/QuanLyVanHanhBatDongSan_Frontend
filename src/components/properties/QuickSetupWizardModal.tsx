import React, { useEffect, useMemo, useState } from 'react';
import type { Building, Floor } from '../../types/properties';
import {
  createArea,
  createBuilding,
  createFloor,
  createRoom,
  getActiveAreas,
  getFloors,
  PropertyApiError,
} from '../../services/propertiesApi';
import { ConfirmDangerDialog } from '../common/ConfirmDangerDialog';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import {
  buildMultiFloorRoomSpecs,
  MAX_QUICK_FLOORS,
  MAX_QUICK_ROOMS,
  MAX_TOTAL_BULK_ROOMS,
} from './quickSetupUtils';
import './quickSetupWizard.css';

export interface QuickSetupResult {
  buildingId: string;
  buildingName: string;
  createdCount: number;
}

interface QuickSetupWizardModalProps {
  open: boolean;
  onClose: () => void;
  onCompleted: (result: QuickSetupResult) => void;
  onSessionExpired: () => void;
  existingBuildings?: Building[];
  defaultBuildingId?: string;
}

interface RoomBatchTask {
  floorId: string;
  floorLevel: number;
  code: string;
  name: string;
}

interface PartialState {
  buildingId: string;
  buildingName: string;
  createdCount: number;
  failedRooms: RoomBatchTask[];
  area: number;
  defaultRent: number;
  defaultDeposit: number;
}

const DEFAULT_AREA_NAME = 'Khu vực chính';

function formatVnd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0 đ';
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export const QuickSetupWizardModal: React.FC<QuickSetupWizardModalProps> = ({
  open,
  onClose,
  onCompleted,
  onSessionExpired,
  existingBuildings = [],
  defaultBuildingId,
}) => {
  const activeBuildings = useMemo(
    () => existingBuildings.filter((b) => b.active),
    [existingBuildings],
  );

  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [targetBuildingId, setTargetBuildingId] = useState(defaultBuildingId || '');
  const [floors, setFloors] = useState<Floor[]>([]);
  const [floorsLoading, setFloorsLoading] = useState(false);
  const [targetFloorId, setTargetFloorId] = useState('');

  const [buildingName, setBuildingName] = useState('');
  const [address, setAddress] = useState('');
  const [floorCount, setFloorCount] = useState('1');
  const [roomCount, setRoomCount] = useState('12');
  const [prefix, setPrefix] = useState('P');
  const [defaultRent, setDefaultRent] = useState('2500000');
  const [defaultDeposit, setDefaultDeposit] = useState('2500000');
  const [roomArea, setRoomArea] = useState('20');

  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [partial, setPartial] = useState<PartialState | null>(null);
  const [completed, setCompleted] = useState<QuickSetupResult | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const effectiveBuildingId = targetBuildingId || defaultBuildingId || activeBuildings[0]?.id || '';

  useEffect(() => {
    if (!open || mode !== 'existing' || !effectiveBuildingId) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => {
        if (!cancelled) setFloorsLoading(true);
        return getFloors(effectiveBuildingId);
      })
      .then((list) => {
        if (cancelled) return;
        setFloors(list);
        setTargetFloorId((prev) => (list.some((f) => f.id === prev) ? prev : list[0]?.id ?? ''));
      })
      .catch(() => {
        if (!cancelled) setFloors([]);
      })
      .finally(() => {
        if (!cancelled) setFloorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, mode, effectiveBuildingId]);

  const isDirty = open && !completed && !submitting && (
    mode === 'new' ? (buildingName.trim() !== '' || address.trim() !== '') : false
  );
  useUnsavedChangesGuard(isDirty);

  const parsedFloors = mode === 'existing' ? 1 : Number(floorCount);
  const parsedCount = Number(roomCount);
  const parsedRent = Number(defaultRent);
  const parsedDeposit = Number(defaultDeposit);
  const parsedArea = Number(roomArea);

  const selectedFloorObj = floors.find((f) => f.id === targetFloorId);

  const previewBatches = useMemo(() => {
    if (!Number.isFinite(parsedCount) || parsedCount < 1) return [];
    if (!Number.isFinite(parsedFloors) || parsedFloors < 1) return [];
    const startLevel = mode === 'existing' && selectedFloorObj ? selectedFloorObj.level : 1;
    return buildMultiFloorRoomSpecs(
      prefix,
      Math.min(MAX_QUICK_FLOORS, parsedFloors),
      Math.min(MAX_QUICK_ROOMS, parsedCount),
      startLevel,
    );
  }, [prefix, parsedFloors, parsedCount, mode, selectedFloorObj]);

  const previewSpecs = useMemo(
    () => previewBatches.flatMap((batch) => batch.rooms),
    [previewBatches],
  );

  if (!open) return null;

  const forceClose = () => {
    setConfirmDiscardOpen(false);
    setError(null);
    setProgressText('');
    setProgressPercent(0);
    setPartial(null);
    setCompleted(null);
    onClose();
  };

  const resetAndClose = () => {
    if (submitting) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    forceClose();
  };

  const runRoomBatch = async (
    buildingId: string,
    buildingDisplayName: string,
    tasks: RoomBatchTask[],
    alreadyCreated: number,
    totalCount: number,
    areaVal: number,
    rentVal: number,
    depositVal: number,
  ) => {
    let createdCount = alreadyCreated;
    const failedRooms: RoomBatchTask[] = [];

    for (let i = 0; i < tasks.length; i += 1) {
      const task = tasks[i];
      setProgressText(`Đang tạo ${task.name} (${createdCount + 1}/${totalCount})...`);
      try {
        await createRoom(buildingId, {
          expectedFloorLevel: task.floorLevel,
          floorId: task.floorId,
          code: task.code,
          name: task.name,
          area: areaVal,
          defaultRent: rentVal,
          defaultDeposit: depositVal,
        });
        createdCount += 1;
      } catch (err) {
        if (err instanceof PropertyApiError && err.status === 401) {
          onSessionExpired();
          return;
        }
        failedRooms.push(task);
      }
      setProgressPercent(Math.round(((alreadyCreated + i + 1) / totalCount) * 100));
    }

    if (failedRooms.length > 0) {
      setPartial({
        buildingId,
        buildingName: buildingDisplayName,
        createdCount,
        failedRooms,
        area: areaVal,
        defaultRent: rentVal,
        defaultDeposit: depositVal,
      });
      setError(
        `Đã tạo được ${createdCount}/${totalCount} phòng. Còn ${failedRooms.length} phòng chưa tạo được (${failedRooms.map((r) => r.code).join(', ')}). Bạn có thể bấm "Thử lại các phòng chưa tạo".`,
      );
      return;
    }

    setPartial(null);
    const result: QuickSetupResult = {
      buildingId,
      buildingName: buildingDisplayName,
      createdCount,
    };
    setCompleted(result);
    setProgressText(`Hoàn tất! Đã tạo ${createdCount} phòng.`);
    setProgressPercent(100);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (mode === 'new') {
      if (!buildingName.trim()) {
        setError('Vui lòng nhập tên dãy trọ hoặc nhà trọ.');
        return;
      }
      if (!address.trim()) {
        setError('Vui lòng nhập địa chỉ nhà trọ.');
        return;
      }
      if (!Number.isInteger(parsedFloors) || parsedFloors < 1 || parsedFloors > MAX_QUICK_FLOORS) {
        setError(`Số tầng phải từ 1 đến ${MAX_QUICK_FLOORS}.`);
        return;
      }
    } else if (!effectiveBuildingId) {
      setError('Vui lòng chọn tòa nhà đang hoạt động.');
      return;
    }

    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > MAX_QUICK_ROOMS) {
      setError(`Số lượng phòng mỗi tầng phải từ 1 đến ${MAX_QUICK_ROOMS}.`);
      return;
    }
    if (previewSpecs.length > MAX_TOTAL_BULK_ROOMS) {
      setError(`Mỗi lần tạo hàng loạt tối đa ${MAX_TOTAL_BULK_ROOMS} phòng (hiện đang chọn ${previewSpecs.length} phòng).`);
      return;
    }
    if (!Number.isFinite(parsedRent) || parsedRent <= 0) {
      setError('Giá thuê mặc định phải lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(parsedDeposit) || parsedDeposit < 0) {
      setError('Tiền cọc mặc định không hợp lệ.');
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
      setError('Diện tích phòng phải lớn hơn 0.');
      return;
    }

    setSubmitting(true);
    setProgressPercent(10);

    try {
      let targetBId = effectiveBuildingId;
      let targetBName = activeBuildings.find((b) => b.id === effectiveBuildingId)?.name ?? '';
      const batchTasks: RoomBatchTask[] = [];

      if (mode === 'new') {
        setProgressText('Đang chuẩn bị khu vực và dãy trọ...');
        const activeAreas = await getActiveAreas();
        let areaId = activeAreas[0]?.id;
        if (!areaId) {
          const createdArea = await createArea({
            name: DEFAULT_AREA_NAME,
            description: 'Tạo tự động từ chế độ tạo nhanh dãy phòng trọ',
          });
          areaId = createdArea.id;
        }

        setProgressPercent(20);
        setProgressText(`Đang tạo dãy trọ "${buildingName.trim()}"...`);
        const createdBuilding = await createBuilding({
          areaId,
          name: buildingName.trim(),
          address: address.trim(),
        });
        targetBId = createdBuilding.id;
        targetBName = createdBuilding.name;

        for (const batch of previewBatches) {
          setProgressText(`Đang tạo ${batch.floorName}...`);
          const createdFloor = await createFloor(targetBId, {
            name: batch.floorName,
            level: batch.floorLevel,
          });
          for (const room of batch.rooms) {
            batchTasks.push({
              floorId: createdFloor.id,
              floorLevel: createdFloor.level,
              code: room.code,
              name: room.name,
            });
          }
        }
      } else {
        let floor = selectedFloorObj;
        if (!floor) {
          const nextLevel = floors.reduce((max, item) => Math.max(max, item.level), 0) + 1;
          setProgressText(`Đang tạo Tầng ${nextLevel}...`);
          floor = await createFloor(targetBId, {
            name: nextLevel === 1 ? 'Tầng trệt' : `Tầng ${nextLevel}`,
            level: nextLevel,
          });
        }
        for (const room of previewSpecs) {
          batchTasks.push({
            floorId: floor.id,
            floorLevel: floor.level,
            code: room.code,
            name: room.name,
          });
        }
      }

      setProgressPercent(30);
      await runRoomBatch(
        targetBId,
        targetBName,
        batchTasks,
        0,
        batchTasks.length,
        parsedArea,
        parsedRent,
        parsedDeposit,
      );
    } catch (err) {
      if (err instanceof PropertyApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Không thể tạo nhanh dãy phòng trọ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryFailed = async () => {
    if (!partial || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const total = partial.createdCount + partial.failedRooms.length;
      await runRoomBatch(
        partial.buildingId,
        partial.buildingName,
        partial.failedRooms,
        partial.createdCount,
        total,
        partial.area,
        partial.defaultRent,
        partial.defaultDeposit,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinish = () => {
    const target = completed ?? (partial ? {
      buildingId: partial.buildingId,
      buildingName: partial.buildingName,
      createdCount: partial.createdCount,
    } : null);
    forceClose();
    if (target) {
      onCompleted(target);
    }
  };

  const previewText = previewSpecs.length <= 4
    ? previewSpecs.map((s) => s.code).join(', ')
    : `${previewSpecs[0].code}, ${previewSpecs[1].code}, ... , ${previewSpecs[previewSpecs.length - 1].code}`;

  return (
    <div className="qsw-backdrop" role="presentation" onClick={resetAndClose}>
      <div
        className="qsw-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qsw-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="qsw-header">
          <div>
            <h2 id="qsw-title">Tạo nhanh dãy phòng trọ</h2>
            <p className="qsw-subtitle">
              Tạo hàng loạt phòng cho nhà trọ 1 tầng hoặc nhiều tầng trong 1 lần nhập, không cần bấm tạo từng phòng.
            </p>
          </div>
          <button
            type="button"
            className="qsw-close-btn"
            aria-label="Đóng cửa sổ tạo nhanh"
            onClick={resetAndClose}
            disabled={submitting}
          >
            ×
          </button>
        </div>

        {completed ? (
          <>
            <div className="qsw-success-box" role="status">
              <h3>Đã tạo xong {completed.createdCount} phòng!</h3>
              <p>
                Tòa nhà / dãy trọ <strong>{completed.buildingName}</strong> đã sẵn sàng với {completed.createdCount} phòng mới.
                Bạn có thể mở danh sách phòng ngay để chỉnh sửa từng phòng hoặc tạo hợp đồng cho khách thuê.
              </p>
            </div>
            <div className="qsw-actions">
              <button type="button" className="prop-btn prop-btn--primary" onClick={handleFinish}>
                Xem danh sách phòng ngay
              </button>
            </div>
          </>
        ) : (
          <form className="qsw-form" onSubmit={(e) => { void handleSubmit(e); }} noValidate>
            {activeBuildings.length > 0 && !partial && (
              <div className="qsw-mode-tabs" role="tablist" aria-label="Chế độ tạo phòng hàng loạt">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'new'}
                  className={`qsw-mode-tab${mode === 'new' ? ' is-active' : ''}`}
                  onClick={() => { setMode('new'); setError(null); }}
                  disabled={submitting}
                >
                  Tạo tòa nhà / dãy trọ mới
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'existing'}
                  className={`qsw-mode-tab${mode === 'existing' ? ' is-active' : ''}`}
                  onClick={() => { setMode('existing'); setError(null); }}
                  disabled={submitting}
                >
                  Thêm vào tòa nhà đã có
                </button>
              </div>
            )}

            <div className="qsw-note">
              {mode === 'new'
                ? 'Không cần tạo từng bước Khu vực → Tòa nhà → Tầng. Chọn số tầng > 1 để tự đánh mã theo tầng (VD: P101..P112, P201..P212).'
                : 'Thêm hàng loạt phòng mới trực tiếp vào tòa nhà và tầng bạn đang quản lý mà không cần tạo lại tòa nhà.'}
            </div>

            {error && (
              <div className="qsw-error" role="alert">
                {error}
              </div>
            )}

            {submitting && (
              <div className="qsw-progress-box" role="status" aria-live="polite">
                <span>{progressText}</span>
                <div className="qsw-progress-bar" aria-hidden="true">
                  <div className="qsw-progress-fill" style={{ width: `${progressPercent}%` }} />
                </div>
              </div>
            )}

            <div className="qsw-grid">
              {mode === 'new' ? (
                <>
                  <div className="qsw-field qsw-field--full">
                    <label htmlFor="qsw-building-name" className="qsw-label">Tên dãy trọ / nhà trọ *</label>
                    <input
                      id="qsw-building-name"
                      className="qsw-input"
                      placeholder="Ví dụ: Nhà trọ Cô Hai"
                      value={buildingName}
                      onChange={(e) => setBuildingName(e.target.value)}
                      disabled={submitting || Boolean(partial)}
                      required
                    />
                  </div>

                  <div className="qsw-field qsw-field--full">
                    <label htmlFor="qsw-address" className="qsw-label">Địa chỉ *</label>
                    <input
                      id="qsw-address"
                      className="qsw-input"
                      placeholder="Ví dụ: 123 Đường Lê Lợi, Phường 1"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      disabled={submitting || Boolean(partial)}
                      required
                    />
                  </div>

                  <div className="qsw-field">
                    <label htmlFor="qsw-floor-count" className="qsw-label">Số tầng *</label>
                    <input
                      id="qsw-floor-count"
                      type="number"
                      min={1}
                      max={MAX_QUICK_FLOORS}
                      className="qsw-input"
                      value={floorCount}
                      onChange={(e) => setFloorCount(e.target.value)}
                      disabled={submitting || Boolean(partial)}
                    />
                    <span className="qsw-hint">1 = dãy trệt; 2–{MAX_QUICK_FLOORS} = nhiều tầng</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="qsw-field qsw-field--full">
                    <label htmlFor="qsw-existing-building" className="qsw-label">Chọn tòa nhà *</label>
                    <select
                      id="qsw-existing-building"
                      className="qsw-input"
                      value={effectiveBuildingId}
                      onChange={(e) => setTargetBuildingId(e.target.value)}
                      disabled={submitting || Boolean(partial)}
                    >
                      {activeBuildings.map((b) => (
                        <option key={b.id} value={b.id}>{b.name} ({b.areaName})</option>
                      ))}
                    </select>
                  </div>

                  <div className="qsw-field qsw-field--full">
                    <label htmlFor="qsw-existing-floor" className="qsw-label">Chọn tầng</label>
                    <select
                      id="qsw-existing-floor"
                      className="qsw-input"
                      value={targetFloorId}
                      onChange={(e) => setTargetFloorId(e.target.value)}
                      disabled={submitting || Boolean(partial) || floorsLoading}
                    >
                      {floors.map((f) => (
                        <option key={f.id} value={f.id}>{f.name} (hiện có {f.roomCount} phòng)</option>
                      ))}
                      <option value="">+ Tự tạo tầng mới tiếp theo</option>
                    </select>
                  </div>
                </>
              )}

              <div className="qsw-field">
                <label htmlFor="qsw-room-count" className="qsw-label">
                  {mode === 'new' && parsedFloors > 1 ? 'Số phòng mỗi tầng *' : 'Số lượng phòng *'}
                </label>
                <input
                  id="qsw-room-count"
                  type="number"
                  min={1}
                  max={MAX_QUICK_ROOMS}
                  className="qsw-input"
                  value={roomCount}
                  onChange={(e) => setRoomCount(e.target.value)}
                  disabled={submitting || Boolean(partial)}
                />
                <span className="qsw-hint">Từ 1 đến {MAX_QUICK_ROOMS} phòng</span>
              </div>

              <div className="qsw-field">
                <label htmlFor="qsw-prefix" className="qsw-label">Ký hiệu phòng</label>
                <input
                  id="qsw-prefix"
                  className="qsw-input"
                  maxLength={6}
                  placeholder="P"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  disabled={submitting || Boolean(partial)}
                />
                <span className="qsw-hint">Ví dụ: P → P01 hoặc P101...</span>
              </div>

              <div className="qsw-field">
                <label htmlFor="qsw-rent" className="qsw-label">Giá thuê mặc định (đ/tháng) *</label>
                <input
                  id="qsw-rent"
                  type="number"
                  min={1000}
                  step={100000}
                  className="qsw-input"
                  value={defaultRent}
                  onChange={(e) => setDefaultRent(e.target.value)}
                  disabled={submitting || Boolean(partial)}
                />
                <span className="qsw-hint">{formatVnd(parsedRent)}</span>
              </div>

              <div className="qsw-field">
                <label htmlFor="qsw-deposit" className="qsw-label">Tiền cọc mặc định (đ)</label>
                <input
                  id="qsw-deposit"
                  type="number"
                  min={0}
                  step={100000}
                  className="qsw-input"
                  value={defaultDeposit}
                  onChange={(e) => setDefaultDeposit(e.target.value)}
                  disabled={submitting || Boolean(partial)}
                />
                <span className="qsw-hint">{formatVnd(parsedDeposit)}</span>
              </div>

              <div className="qsw-field">
                <label htmlFor="qsw-area" className="qsw-label">Diện tích mỗi phòng (m²)</label>
                <input
                  id="qsw-area"
                  type="number"
                  min={1}
                  step={1}
                  className="qsw-input"
                  value={roomArea}
                  onChange={(e) => setRoomArea(e.target.value)}
                  disabled={submitting || Boolean(partial)}
                />
              </div>
            </div>

            {previewSpecs.length > 0 && (
              <div className="qsw-preview">
                Hệ thống sẽ tạo <strong>{previewSpecs.length} phòng</strong>
                {mode === 'new' && previewBatches.length > 1 ? ` trên ${previewBatches.length} tầng` : ''}:{' '}
                <strong>{previewText}</strong>
              </div>
            )}

            <div className="qsw-actions">
              <button type="button" className="prop-btn prop-btn--outline" onClick={resetAndClose} disabled={submitting}>
                Đóng
              </button>
              {partial ? (
                <>
                  {partial.createdCount > 0 && (
                    <button type="button" className="prop-btn prop-btn--outline" onClick={handleFinish} disabled={submitting}>
                      Xem {partial.createdCount} phòng đã tạo
                    </button>
                  )}
                  <button type="button" className="prop-btn prop-btn--primary" onClick={() => { void handleRetryFailed(); }} disabled={submitting}>
                    Thử lại {partial.failedRooms.length} phòng chưa tạo
                  </button>
                </>
              ) : (
                <button type="submit" className="prop-btn prop-btn--primary" disabled={submitting}>
                  {submitting ? 'Đang tạo phòng...' : `Tạo ngay ${previewSpecs.length || ''} phòng`}
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      <ConfirmDangerDialog
        open={confirmDiscardOpen}
        title="Đóng cửa sổ tạo nhanh?"
        message="Bạn đang nhập dở thông tin dãy phòng trọ. Nếu đóng bây giờ, thông tin vừa gõ sẽ chưa được lưu."
        reassurance="Các phòng đã tạo trước đó trong hệ thống vẫn giữ nguyên, không bị mất."
        confirmLabel="Đóng và bỏ thông tin vừa gõ"
        cancelLabel="Quay lại tiếp tục nhập"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={forceClose}
      />
    </div>
  );
};
