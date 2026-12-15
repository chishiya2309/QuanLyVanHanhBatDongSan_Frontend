import { textLimit } from './textLimit';
import React, { useState } from 'react';
import { PropertyDialog } from './PropertyDialog';
import type { Floor, RoomDetail, CreateRoomInput, UpdateRoomInput } from '../../types/properties';
import { caretOffsetForDigitCount, formatVndInput, MAX_ROOM_PRICE, parseVndInput } from '../../utils/vndInput';

function priceError(label: string, digits: string, original?: number) {
  if (digits === '') return 'Vui lòng nhập ' + label.toLowerCase() + '.';
  const max = String(MAX_ROOM_PRICE);
  if (digits === String(original) || digits.length < max.length || (digits.length === max.length && digits <= max)) return '';
  return label + ' vượt quá giới hạn cho phép. Vui lòng nhập tối đa ' + formatVndInput(MAX_ROOM_PRICE) + ' đồng.';
}

function validateArea(value: string) {
  if (!value) return 'Vui lòng nhập diện tích phòng.';
  if (!/^-?\d+(?:\.\d+)?$/.test(value)) return 'Diện tích phải là số hợp lệ, ví dụ 28 hoặc 28,5.';
  if (Number(value) < 0) return 'Diện tích không được là số âm.';
  if (Number(value) === 0) return 'Diện tích phải lớn hơn 0.';
  if (Number(value) >= 100000000) return 'Diện tích vượt quá giới hạn cho phép. Vui lòng nhập tối đa 99.999.999,99 m².';
  if ((value.split('.')[1]?.length ?? 0) > 2) return 'Diện tích chỉ được có tối đa 2 chữ số sau dấu thập phân.';
  return '';
}

interface RoomModalProps {
  isOpen: boolean;
  buildingId: string;
  buildingName?: string;
  floors: Floor[];
  defaultFloorId?: string;
  onRetryFloors?: () => void;
  onFieldChange?: (field: 'code' | 'name' | 'area' | 'defaultRent' | 'defaultDeposit') => void;
  onSelectFloor?: () => void;
  syncing?: boolean;
  buildingUnavailable?: boolean;
  roomDetail: RoomDetail | null; // null = create mode
  isPending: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onClose: () => void;
  continueCount?: number;
  savedCode?: string;
  onSubmit: (input: CreateRoomInput | UpdateRoomInput, again?: boolean) => void;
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
  onFieldChange, onSelectFloor,
  syncing, buildingUnavailable,
  roomDetail,
  isPending,
  error,
  fieldErrors,
  onClose,
  onSubmit, continueCount = 0, savedCode,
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
        version: -1,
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
  const [acknowledged, acknowledge] = useState<Floor | null>(null);
  const ready = !syncing && !onRetryFloors;
  if (!roomDetail && ready && selectedFloorObj && acknowledged?.id !== selectedFloorObj.id) {
    acknowledge(selectedFloorObj);
    setFloorId(selectedFloorObj.id);
  }
  const floorId = selectedFloorObj?.id ?? '';
  const previous = !roomDetail && acknowledged?.id === floorId ? acknowledged : null;
  const moved = previous && selectedFloorObj && previous.level !== selectedFloorObj.level;
  const missing = ready && !roomDetail && selectedFloorId && !selectedFloorObj;
  const floorError = fieldErrors.floorId || (missing ? 'Tầng được chọn không hợp lệ. Vui lòng chọn tầng khác để tiếp tục.' : '');
  const floorControl = React.useRef<HTMLSelectElement>(null);
  const addFloor = React.useRef<HTMLButtonElement>(null);
  const retry = React.useRef<HTMLButtonElement>(null);
  const floorBlocked = syncing || buildingUnavailable || Boolean(onRetryFloors);
  React.useEffect(() => {
    if (floorError && !isPending && !roomDetail) {
      (retry.current ?? floorControl.current ?? addFloor.current)?.focus();
    }
  }, [floorError, isPending, roomDetail]);
  const floorOptions =
    roomDetail && selectedFloorObj && !floors.some((floor) => floor.id === selectedFloorObj.id)
      ? [selectedFloorObj, ...floors]
      : floors;
  const [code, setCode] = useState(roomDetail?.code ?? '');
  const [name, setName] = useState(roomDetail?.name ?? '');
  const formRef = React.useRef<HTMLFormElement>(null);
  const firstError = fieldErrors.code ? 'room-code' : fieldErrors.name ? 'room-name'
    : fieldErrors.area ? 'room-area' : fieldErrors.defaultRent ? 'room-rent'
    : fieldErrors.defaultDeposit ? 'room-deposit' : null;
  React.useEffect(() => {
    if (isPending || floorError || !firstError) return;
    const input = formRef.current?.querySelector<HTMLInputElement>('#' + firstError);
    if (!input || input.disabled) return;
    input.focus({ preventScroll: true });
    input.closest('.prop-field')?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
  }, [isPending, floorError, firstError]);

  const previousSave = React.useRef(continueCount);
  const [lastSave, setLastSave] = useState(continueCount);
  if (lastSave !== continueCount) {
    setLastSave(continueCount);
    setCode('');
    setName('');
  }
  React.useEffect(() => {
    if (isPending || previousSave.current === continueCount) return;
    previousSave.current = continueCount;
    formRef.current?.querySelector<HTMLInputElement>('#room-code')?.focus();
  }, [continueCount, isPending]);
  const codeLimit = textLimit('room-code', code, fieldErrors.code);
  const nameLimit = textLimit('room-name', name, fieldErrors.name);
  const [areaText, setArea] = useState(String(roomDetail?.area ?? 28));
  const area = areaText.trim().replace(',', '.');
  const areaRef = React.useRef<HTMLInputElement>(null);
  const [areaTouched, setAreaTouched] = useState(false);
  const areaError = (areaTouched && validateArea(area)) || fieldErrors.area;
  const [defaultRent, setDefaultRent] = useState(String(roomDetail?.defaultRent ?? 4500000));
  const [defaultDeposit, setDefaultDeposit] = useState(String(roomDetail?.defaultDeposit ?? 4500000));
  const rentRef = React.useRef<HTMLInputElement>(null);
  const depositRef = React.useRef<HTMLInputElement>(null);
  const rentError = priceError('Giá thuê', defaultRent, roomDetail?.defaultRent);
  const depositError = priceError('Tiền cọc', defaultDeposit, roomDetail?.defaultDeposit);

  const handleCurrencyChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const inputEl = e.target;
    const rawValue = inputEl.value;
    const selectionStart = inputEl.selectionStart ?? rawValue.length;
    const digitsBeforeCaret = rawValue.slice(0, selectionStart).replace(/\D/g, '').length;
    const parsed = parseVndInput(rawValue);
    const formatted = formatVndInput(parsed);

    setter(parsed);
    onFieldChange?.(inputEl.id === 'room-rent' ? 'defaultRent' : 'defaultDeposit');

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
    if (isPending || floorBlocked) return;
    if (!isLocked && (codeLimit.error || nameLimit.error)) {
      e.currentTarget.querySelector<HTMLInputElement>(codeLimit.error ? '#room-code' : '#room-name')?.focus();
      return;
    }
    if (!isLocked && validateArea(area)) {
      setAreaTouched(true);
      areaRef.current?.focus();
      return;
    }
    if (rentError || depositError) {
      (rentError ? rentRef : depositRef).current?.focus();
      return;
    }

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
      if (moved || !selectedFloorObj || !floorId || !code.trim() || !name.trim()) return;
      const input: CreateRoomInput = {
        floorId,
        expectedFloorLevel: selectedFloorObj.level,
        code: code.trim(),
        name: name.trim(),
        area: Number(area),
        defaultRent: Number(defaultRent),
        defaultDeposit: Number(defaultDeposit),
      };
      if ((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'continue') onSubmit(input, true);
      else onSubmit(input);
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

        <form ref={formRef} onSubmit={handleSubmit}>
          <div className="prop-dialog-body">
            {error && !fieldErrors.code && !fieldErrors.name && !fieldErrors.area && !fieldErrors.defaultRent && !fieldErrors.defaultDeposit && (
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
                  {selectedFloorObj && selectedFloorObj.version !== -1 && !moved && onOpenEditFloor && (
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
              {buildingUnavailable && !error && <p role="alert" className="prop-field-error">Tòa nhà hoặc khu vực đã ngừng hoạt động.</p>}
              {syncing && !acknowledged && !roomDetail ? <p role="status">Đang kiểm tra danh sách tầng…</p> : !roomDetail && floorOptions.length === 0 && !onRetryFloors ? (
                <div className="prop-banner prop-banner--warn">
                  <p>Tòa nhà chưa có tầng nào. Vui lòng thêm tầng trước khi khai báo phòng.</p>
                </div>
              ) : (
                <select
                  id="room-floor"
                  ref={floorControl}
                  aria-invalid={Boolean(floorError || moved)}
                  aria-describedby={floorError ? 'room-floor-error' : undefined}
                  className="prop-select"
                  value={floorId}
                  onChange={(e) => {
                    acknowledge(floors.find(item => item.id === e.target.value) ?? null);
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
              {floorError && <p id="room-floor-error" role="alert" className="prop-field-error">{floorError}</p>}
              {ready && previous && selectedFloorObj && (moved ?
                <div role="alert" className="prop-banner prop-banner--warn">
                  <p>“{selectedFloorObj.name}” đã chuyển từ cấp {previous.level} sang cấp {selectedFloorObj.level}. Hãy xác nhận hoặc chọn tầng khác.</p>
                  <button className="prop-btn" type="button" disabled={isPending || buildingUnavailable}
                    onClick={() => acknowledge(selectedFloorObj)}>Xác nhận tầng hiện tại</button>
                </div> : previous.name !== selectedFloorObj.name &&
                <p role="status">“{previous.name}” đã đổi tên thành “{selectedFloorObj.name}”.</p>)}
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
                {...codeLimit.input}
                className="prop-input"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  onFieldChange?.('code');
                }}
                placeholder="VD: P101, A202, Studio-1..."
                required={!isLocked}
                disabled={isPending || isLocked}
                data-initial-focus={!isLocked || undefined}
              />
              {savedCode && !roomDetail && !code && <p className="prop-help" role="status">Đã lưu {savedCode}. Nhập mã phòng tiếp theo.</p>}
              <p {...codeLimit.description}>{codeLimit.hint}</p>
            </div>

            {/* Room Name */}
            <div className="prop-field">
              <label htmlFor="room-name">
                Tên phòng (*) {isLocked && <span title="Đã khóa do có hợp đồng">(Đã khóa)</span>}
              </label>
              <input
                id="room-name"
                {...nameLimit.input}
                className="prop-input"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  onFieldChange?.('name');
                }}
                placeholder="VD: Phòng Studio Ban Công 101..."
                required={!isLocked}
                disabled={isPending || isLocked}
              />
              <p {...nameLimit.description}>{nameLimit.hint}</p>
            </div>

            {/* Room Area */}
            <div className="prop-field">
              <label htmlFor="room-area">
                Diện tích phòng (m²) (*) {isLocked && <span title="Đã khóa do có hợp đồng">(Đã khóa)</span>}
              </label>
              <input
                id="room-area"
                ref={areaRef}
                type="text"
                inputMode="decimal"
                aria-required={!isLocked}
                aria-invalid={Boolean(areaError)}
                aria-describedby={areaError ? 'room-area-error' : undefined}
                onBlur={() => setAreaTouched(true)}
                className="prop-input"
                value={areaText}
                onChange={(event) => {
                  const value = event.target.value;
                  setArea(value);
                  // Allow a decimal separator while the user is still typing.
                  setAreaTouched(value !== '' && value !== '-' && !/^\d+[.,]$/.test(value));
                  onFieldChange?.('area');
                }}
                placeholder="VD: 28,5"
                disabled={isPending || isLocked}
              />
              {areaError && <p id="room-area-error" role="alert" className="prop-field-error">{areaError}</p>}
            </div>

            <div className="room-default-prices">
              {/* Default Rent */}
              <div className="prop-field">
                <label htmlFor="room-rent">Giá thuê mặc định (VNĐ/tháng) (*)</label>
                <input
                  id="room-rent"
                  ref={rentRef}
                  aria-required="true"
                  aria-invalid={Boolean(rentError || fieldErrors.defaultRent)}
                  aria-describedby={rentError || fieldErrors.defaultRent ? 'room-rent-error' : undefined}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className="prop-input num"
                  value={formatVndInput(defaultRent)}
                  onChange={(e) => handleCurrencyChange(e, setDefaultRent)}
                  placeholder="VD: 5.000.000"
                  disabled={isPending}
                />
                {(rentError || fieldErrors.defaultRent) && (
                  <p role="alert" id="room-rent-error" className="prop-field-error">{rentError || fieldErrors.defaultRent}</p>
                )}
              </div>

              {/* Default Deposit */}
              <div className="prop-field">
                <label htmlFor="room-deposit">Tiền cọc mặc định (VNĐ) (*)</label>
                <input
                  id="room-deposit"
                  ref={depositRef}
                  aria-required="true"
                  aria-invalid={Boolean(depositError || fieldErrors.defaultDeposit)}
                  aria-describedby={depositError || fieldErrors.defaultDeposit ? 'room-deposit-error' : undefined}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className="prop-input num"
                  value={formatVndInput(defaultDeposit)}
                  onChange={(e) => handleCurrencyChange(e, setDefaultDeposit)}
                  placeholder="VD: 5.000.000"
                  disabled={isPending}
                />
                {(depositError || fieldErrors.defaultDeposit) && (
                  <p role="alert" id="room-deposit-error" className="prop-field-error">{depositError || fieldErrors.defaultDeposit}</p>
                )}
              </div>
            </div>

            {!roomDetail && (
              <p className="prop-help">
                Phòng mới tạo sẽ mặc định ở trạng thái <strong>Đang trống (VACANT)</strong>.
              </p>
            )}
          </div>

          <div className="prop-dialog-footer room-save-actions">
            <button type="button" className="prop-btn" onClick={onClose} disabled={isPending}>
              Hủy
            </button>
            <button
              type="submit"
              className="prop-btn prop-btn--primary"
              disabled={isPending || floorBlocked || Boolean(moved) || (!roomDetail && (!floorId || !code.trim() || !name.trim()))}
            >
              {isPending ? 'Đang lưu...' : roomDetail ? 'Lưu thay đổi' : 'Khai báo phòng'}
            </button>
            {!roomDetail && <button value="continue" className="prop-btn"
              disabled={isPending || floorBlocked || Boolean(moved) || !floorId || !code.trim() || !name.trim()}>
              Lưu và thêm tiếp
            </button>}
          </div>
        </form>
      </PropertyDialog>
  );
};

