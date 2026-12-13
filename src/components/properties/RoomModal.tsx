import React, { useState } from 'react';
import { PropertyDialog } from './PropertyDialog';
import type { Floor, RoomDetail, CreateRoomInput, UpdateRoomInput } from '../../types/properties';
import { caretOffsetForDigitCount, formatVndInput, parseVndInput } from '../../utils/vndInput';

interface RoomModalProps {
  isOpen: boolean;
  buildingId: string;
  buildingName?: string;
  floors: Floor[];
  defaultFloorId?: string;
  onRetryFloors?: () => void;
  onSelectFloor?: () => void;
  buildingUnavailable?: boolean;
  roomDetail: RoomDetail | null; // null = create mode
  isPending: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onClose: () => void;
  onSubmit: (input: CreateRoomInput | UpdateRoomInput) => void;
  onOpenAddFloor: () => void;
  onOpenEditFloor?: (floor: Floor) => void;
}

export const RoomModal: React.FC<RoomModalProps> = (props) => {
  if (!props.isOpen) return null;
  return (
    <RoomModalForm
      key={`${props.buildingId}:${props.roomDetail?.id ?? 'create'}`}
      {...props}
    />
  );
};

const RoomModalForm: React.FC<RoomModalProps> = ({
  buildingName,
  floors,
  defaultFloorId,
  onRetryFloors,
  onSelectFloor,
  buildingUnavailable,
  roomDetail,
  isPending,
  error,
  fieldErrors,
  onClose,
  onSubmit,
  onOpenAddFloor,
  onOpenEditFloor,
}) => {
  const [selectedFloorId, setFloorId] = useState<string | null>(
    roomDetail?.floorId ?? defaultFloorId ?? null
  );
  const [prevDefaultFloorId, setPrevDefaultFloorId] = useState<string | undefined>(defaultFloorId);
  if (defaultFloorId !== prevDefaultFloorId) {
    setPrevDefaultFloorId(defaultFloorId);
    if (!roomDetail && defaultFloorId !== undefined) {
      setFloorId(defaultFloorId);
    }
  }
  const fallbackEditFloor: Floor | null = roomDetail
    ? {
        id: roomDetail.floorId,
        buildingId: roomDetail.buildingId,
        name: roomDetail.floorName ?? '',
        level: roomDetail.floorLevel ?? 0,
        roomCount: 0,
        createdAt: '',
        updatedAt: '',
      }
    : null;
  const selectedFloorObj = roomDetail
    ? floors.find((floor) => floor.id === roomDetail.floorId) ?? fallbackEditFloor
    : selectedFloorId === null
      ? floors[0] ?? null
      : floors.find((floor) => floor.id === selectedFloorId) ?? null;
  const floorId = selectedFloorObj?.id ?? '';
  const floorControl = React.useRef<HTMLSelectElement>(null);
  const addFloor = React.useRef<HTMLButtonElement>(null);
  const retry = React.useRef<HTMLButtonElement>(null);
  const floorBlocked = buildingUnavailable || Boolean(onRetryFloors);
  React.useEffect(() => {
    if (fieldErrors.floorId && !isPending && !roomDetail) {
      (retry.current ?? floorControl.current ?? addFloor.current)?.focus();
    }
  }, [fieldErrors.floorId, isPending, roomDetail]);
  const floorOptions =
    roomDetail && selectedFloorObj && !floors.some((floor) => floor.id === selectedFloorObj.id)
      ? [selectedFloorObj, ...floors]
      : floors;
  const [code, setCode] = useState(roomDetail?.code ?? '');
  const [name, setName] = useState(roomDetail?.name ?? '');
  const [area, setArea] = useState<number | ''>(roomDetail?.area ?? 28);
  const [defaultRent, setDefaultRent] = useState<number | ''>(roomDetail?.defaultRent ?? 4500000);
  const [defaultDeposit, setDefaultDeposit] = useState<number | ''>(roomDetail?.defaultDeposit ?? 4500000);

  const handleCurrencyChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<number | ''>>
  ) => {
    const inputEl = e.target;
    const rawValue = inputEl.value;
    const selectionStart = inputEl.selectionStart ?? rawValue.length;
    const digitsBeforeCaret = rawValue.slice(0, selectionStart).replace(/\D/g, '').length;
    const parsed = parseVndInput(rawValue);
    const formatted = formatVndInput(parsed);

    setter(parsed);

    const nextCaret = caretOffsetForDigitCount(formatted, digitsBeforeCaret);
    window.requestAnimationFrame(() => {
      if (document.activeElement === inputEl) {
        inputEl.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  // Determine if basic fields (code, name, area) are locked
  const isLocked = roomDetail ? !roomDetail.canEditBasicInfo : false;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (defaultRent === '' || defaultDeposit === '') return;

    if (roomDetail) {
      // Edit mode
      const input: UpdateRoomInput = {
        defaultRent: Number(defaultRent),
        defaultDeposit: Number(defaultDeposit),
      };
      if (!isLocked) {
        input.code = code.trim();
        input.name = name.trim();
        input.area = area !== '' ? Number(area) : undefined;
      }
      onSubmit(input);
    } else {
      // Create mode
      if (isPending || floorBlocked || !floorId || !code.trim() || !name.trim() || area === '') return;
      onSubmit({
        floorId,
        code: code.trim(),
        name: name.trim(),
        area: Number(area),
        defaultRent: Number(defaultRent),
        defaultDeposit: Number(defaultDeposit),
      });
    }
  };

  return (
    <PropertyDialog labelledBy="room-modal-title" onClose={onClose} pending={isPending}>
        <div className="prop-dialog-header">
          <div>
            <h2 id="room-modal-title">{roomDetail ? `Cập nhật phòng: ${roomDetail.code}` : 'Khai báo phòng mới'}</h2>
            {buildingName && <p className="prop-help" style={{ margin: 0 }}>Tòa nhà: {buildingName}</p>}
          </div>
          <button type="button" className="prop-btn prop-btn--outline prop-btn--sm" aria-label="Đóng hộp thoại" onClick={onClose} disabled={isPending}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="prop-dialog-body">
            {error && (
              <div className="prop-banner prop-banner--error" role="alert">
                <p>{error}</p>
              </div>
            )}

            {/* Lock warning banner for UC14 */}
            {isLocked && (
              <div className="prop-banner prop-banner--warn" role="alert">
                <p>
                  <strong>Thông tin phòng đang được khóa:</strong> Phòng đang có hợp đồng thuê hoặc giữ chỗ còn hiệu lực.
                  Hệ thống đã khóa mã phòng, tên và diện tích. Bạn chỉ được phép cập nhật giá thuê và tiền cọc mặc định.
                </p>
              </div>
            )}

            {/* Floor selector (editable in create mode, read-only with edit-floor action in edit mode) */}
            <div className="prop-field">
              <div className="prop-field-header">
                <label htmlFor="room-floor">{roomDetail ? 'Tầng trực thuộc' : 'Tầng trực thuộc (*)'}</label>
                <div className="prop-field-actions">
                  {selectedFloorObj && onOpenEditFloor && (
                    <button
                      type="button"
                      className="prop-link-action prop-link-action--muted"
                      onClick={() => onOpenEditFloor(selectedFloorObj)}
                      disabled={isPending || floorBlocked}
                    >
                      Sửa tầng
                    </button>
                  )}
                  {!roomDetail && (
                    <button
                      type="button"
                      className="prop-link-action"
                      ref={addFloor}
                      onClick={onOpenAddFloor}
                      disabled={isPending || floorBlocked}
                    >
                      + Thêm tầng mới
                    </button>
                  )}
                </div>
              </div>
              {!roomDetail && floorOptions.length === 0 && !onRetryFloors ? (
                <div className="prop-banner prop-banner--warn">
                  <p>Tòa nhà chưa có tầng nào. Vui lòng thêm tầng trước khi khai báo phòng.</p>
                </div>
              ) : (
                <select
                  id="room-floor"
                  ref={floorControl}
                  aria-invalid={Boolean(fieldErrors.floorId)}
                  aria-describedby={fieldErrors.floorId ? 'room-floor-error' : undefined}
                  className="prop-select"
                  value={floorId}
                  onChange={(e) => {
                    setFloorId(e.target.value);
                    if (e.target.value) onSelectFloor?.();
                  }}
                  required={!roomDetail}
                  disabled={isPending || floorBlocked || Boolean(roomDetail)}
                >
                  {!roomDetail && <option value="">-- Chọn tầng --</option>}
                  {floorOptions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} (Cấp {f.level})
                    </option>
                  ))}
                </select>
              )}
              {fieldErrors.floorId && <p id="room-floor-error" role="alert" className="prop-field-error">{fieldErrors.floorId}</p>}
              {onRetryFloors && <button ref={retry} type="button" className="prop-btn" disabled={isPending}
                onClick={onRetryFloors}>Thử lại</button>}
            </div>

            {/* Room Code */}
            <div className="prop-field">
              <label htmlFor="room-code">
                Mã phòng (*) {isLocked && <span title="Đã khóa do có hợp đồng">(Đã khóa)</span>}
              </label>
              <input
                id="room-code"
                className="prop-input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: P101, A202, Studio-1..."
                required={!isLocked}
                disabled={isPending || isLocked}
                autoFocus={!isLocked}
              />
              {fieldErrors.code && <p className="prop-field-error">{fieldErrors.code}</p>}
            </div>

            {/* Room Name */}
            <div className="prop-field">
              <label htmlFor="room-name">
                Tên phòng (*) {isLocked && <span title="Đã khóa do có hợp đồng">(Đã khóa)</span>}
              </label>
              <input
                id="room-name"
                className="prop-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Phòng Studio Ban Công 101..."
                required={!isLocked}
                disabled={isPending || isLocked}
              />
              {fieldErrors.name && <p className="prop-field-error">{fieldErrors.name}</p>}
            </div>

            {/* Room Area */}
            <div className="prop-field">
              <label htmlFor="room-area">
                Diện tích phòng (m²) (*) {isLocked && <span title="Đã khóa do có hợp đồng">(Đã khóa)</span>}
              </label>
              <input
                id="room-area"
                type="number"
                step="any"
                min="0.01"
                className="prop-input"
                value={area}
                onChange={(e) => setArea(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="VD: 28.5"
                required={!isLocked}
                disabled={isPending || isLocked}
              />
              {fieldErrors.area && <p className="prop-field-error">{fieldErrors.area}</p>}
            </div>

            <div className="room-default-prices">
              {/* Default Rent */}
              <div className="prop-field">
                <label htmlFor="room-rent">Giá thuê mặc định (VNĐ/tháng) (*)</label>
                <input
                  id="room-rent"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className="prop-input num"
                  value={formatVndInput(defaultRent)}
                  onChange={(e) => handleCurrencyChange(e, setDefaultRent)}
                  placeholder="VD: 5.000.000"
                  required
                  disabled={isPending}
                />
                {fieldErrors.defaultRent && <p className="prop-field-error">{fieldErrors.defaultRent}</p>}
              </div>

              {/* Default Deposit */}
              <div className="prop-field">
                <label htmlFor="room-deposit">Tiền cọc mặc định (VNĐ) (*)</label>
                <input
                  id="room-deposit"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className="prop-input num"
                  value={formatVndInput(defaultDeposit)}
                  onChange={(e) => handleCurrencyChange(e, setDefaultDeposit)}
                  placeholder="VD: 5.000.000"
                  required
                  disabled={isPending}
                />
                {fieldErrors.defaultDeposit && <p className="prop-field-error">{fieldErrors.defaultDeposit}</p>}
              </div>
            </div>

            {!roomDetail && (
              <p className="prop-help">
                Phòng mới tạo sẽ mặc định ở trạng thái <strong>Đang trống (VACANT)</strong>.
              </p>
            )}
          </div>

          <div className="prop-dialog-footer">
            <button type="button" className="prop-btn" onClick={onClose} disabled={isPending}>
              Hủy
            </button>
            <button
              type="submit"
              className="prop-btn prop-btn--primary"
              disabled={isPending || floorBlocked || (!roomDetail && (!floorId || !code.trim() || !name.trim() || area === ''))}
            >
              {isPending ? 'Đang lưu...' : roomDetail ? 'Lưu thay đổi' : 'Khai báo phòng'}
            </button>
          </div>
        </form>
      </PropertyDialog>
  );
};

