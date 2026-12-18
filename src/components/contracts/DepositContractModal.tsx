import { caretOffsetForDigitCount, formatVndInput, parseVndInput } from '../../utils/vndInput';
import { RoomSearchCombobox } from './RoomSearchCombobox';
import { CustomerSearchCombobox } from './CustomerSearchCombobox';
import { searchTerm } from '../../utils/customerSearch';
import React, { useState, useEffect } from 'react';
import type {
  AvailableCustomerForDeposit,
  AvailableRoomForDeposit,
  DepositContract,
  CreateDepositContractInput,
  UpdateDepositContractInput,
} from '../../types/depositContract';
import {
  createDepositContract,
  updateDepositContract,
  getAvailableCustomersForDeposit,
  getAvailableRoomsForDeposit,
  quickCreateCustomer,
  DepositContractApiError,
} from '../../services/depositContractApi';
import { useDepositCashForm } from '../../hooks/useDepositCashForm';
import { DepositCashFields } from './DepositCashFields';

const positiveAmountMessage = 'Số tiền cọc phải lớn hơn 0';

const dateOrderMessage = 'Ngày dự kiến nhận phòng không được trước ngày đặt cọc';

function dateInputError(input: HTMLInputElement, label: string) {
  // A native date input exposes an empty value for both invalid and missing dates.
  if (input.validity.badInput) return label + ' không hợp lệ';
  if (!input.value) return 'Vui lòng nhập ' + label.toLowerCase();
  return undefined;
}

function focusField(id: string) {
  const input = document.getElementById(id);
  input?.focus({ preventScroll: true });
  input?.scrollIntoView?.({ block: 'center' });
}

interface DepositContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (savedContract: DepositContract) => void;
  contractToEdit?: DepositContract | null;
  onSessionExpired?: () => void;
}

export const DepositContractModal: React.FC<DepositContractModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  contractToEdit,
  onSessionExpired,
}) => {
  const isEditing = Boolean(contractToEdit);

  const [customers, setCustomers] = useState<AvailableCustomerForDeposit[]>([]);
  const [rooms, setRooms] = useState<AvailableRoomForDeposit[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [manualAmount, setManualAmount] = useState(false);
  const [previousRoom, setPreviousRoom] = useState<{ id: string; amount: string; manual: boolean }>();
  const [roomError, setRoomError] = useState('');
  const selectedRoom = rooms.find(r => r.id === roomId);
  const originalRoom = contractToEdit && roomId === contractToEdit.roomId;
  const suggestion = selectedRoom?.defaultDeposit ?? 0;
  const [amountDigits, setAmountValue] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [serverAmountError, setServerAmountError] = useState('');
  const setAmountDigits = (value: string) => {
    setServerAmountError('');
    setAmountValue(value);
  };
  const amountRequired = amountDigits === '' || amountDigits === '-' ? '' : Number(amountDigits);
  const amountError = serverAmountError || (amountTouched && (amountRequired === '' || amountRequired <= 0)
    ? positiveAmountMessage
    : amountTouched && !Number.isSafeInteger(amountRequired) ? 'Số tiền cọc vượt quá giới hạn cho phép' : '');
  const reservedInput = React.useRef<HTMLInputElement>(null);
  const moveInInput = React.useRef<HTMLInputElement>(null);
  const [reservedFrom, setReservedFrom] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [dateErrors, setDateErrors] = useState<{ reservedFrom?: string; moveInDate?: string }>({});
  const moveInError = reservedFrom && moveInDate && moveInDate < reservedFrom
    ? dateOrderMessage : dateErrors.moveInDate;
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recordDepositNow, setRecordDepositNow] = useState(false);

  const cashForm = useDepositCashForm({
    active: isOpen && !isEditing && recordDepositNow,
    mode: 'DEPOSIT_RECEIPT',
    defaultAmount: typeof amountRequired === 'number' ? amountRequired : undefined,
    maxAmount: typeof amountRequired === 'number' ? amountRequired : undefined,
  });

  // Quick Customer Create State
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickFullName, setQuickFullName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickIdentityNo, setQuickIdentityNo] = useState('');
  const [quickEmail, setQuickEmail] = useState('');
  const [quickCustomerError, setQuickCustomerError] = useState<string | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);

  const [query, setQuery] = useState('');
  const [customerError, setCustomerError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  const openQuick = () => {
    const term = searchTerm(query);
    setQuickPhone(/^0\d{9}$/.test(term) ? term : '');
    setQuickFullName(/^\p{L}[\p{L}\p{M}\s.'’-]*$/u.test(query.trim()) ? query.trim() : '');
    setQuickIdentityNo('');
    setQuickEmail('');
    setQuickCustomerError(null);
    setShowQuickCustomer(true);
  };

  const cancelQuick = () => {
    if (quickSaving) return;
    setShowQuickCustomer(false);
    requestAnimationFrame(() => document.getElementById('customer-select')?.focus());
  };

  // Initialize form
  useEffect(() => {
    let active = true;
    if (!isOpen) {
      void Promise.resolve().then(() => {
        if (!active) return;
        setErrorMessage(null);
        setRecordDepositNow(false);
        cashForm.reset();
        setShowQuickCustomer(false);
        setQuickFullName('');
        setQuickPhone('');
        setQuickIdentityNo('');
        setQuickEmail('');
        setQuickCustomerError(null);
      });
      return () => { active = false; };
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    const nextWeekStr = nextWeekDate.toISOString().split('T')[0];

    void Promise.resolve().then(() => {
      if (!active) return;
      if (contractToEdit) {
        setCustomerId(contractToEdit.customerId);
        setRoomId(contractToEdit.roomId);
        setAmountDigits(String(contractToEdit.amountRequired));
        setReservedFrom(contractToEdit.reservedFrom);
        setMoveInDate(contractToEdit.moveInDate);
        setNote(contractToEdit.note || '');
      } else {
        setCustomerId('');
        setRoomId('');
        setAmountDigits('');
        setReservedFrom(todayStr);
        setMoveInDate(nextWeekStr);
        setNote('');
      }
      setQuery('');
      setCustomerError('');
      setCustomers([]);
      setRooms([]);
      setPreviousRoom(undefined);
      setManualAmount(!!contractToEdit);
      setAmountTouched(false);
      setDateErrors({});
      setRoomError('');
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, contractToEdit]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setLoadFailed(false);
      setLoadingData(true);
    });

    // Fetch available customers & rooms
    Promise.all([getAvailableCustomersForDeposit(), getAvailableRoomsForDeposit()])
      .then(([custList, roomList]) => {
        if (!active) return;
        setCustomers(custList);
        setRooms(roomList);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => { active = false; };
  }, [isOpen, retry]);

  const handleRoomChange = (room?: AvailableRoomForDeposit) => {
    setRoomError('');
    if (!room) {
      if (!contractToEdit || !previousRoom) {
        setPreviousRoom({ id: roomId, amount: amountDigits, manual: manualAmount });
      }
      setRoomId('');
      return;
    }
    setRoomId(room.id);
    if (!manualAmount) setAmountDigits(room.defaultDeposit > 0 ? String(room.defaultDeposit) : '');
  };

  const cancelRoomChange = () => {
    if (!previousRoom) return;
    setRoomId(previousRoom.id);
    setAmountDigits(previousRoom.amount);
    setManualAmount(previousRoom.manual);
    setPreviousRoom(undefined);
    setRoomError('');
  };

  const handleQuickCreateCustomer = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!quickFullName.trim()) {
      setQuickCustomerError('Vui lòng nhập họ và tên khách thuê');
      return;
    }
    try {
      setQuickSaving(true);
      setQuickCustomerError(null);
      const newCust = await quickCreateCustomer({
        fullName: quickFullName.trim(),
        phone: quickPhone.trim() || undefined,
        identityNo: quickIdentityNo.trim() || undefined,
        email: quickEmail.trim() || undefined,
      });
      setCustomers((prev) => [...prev, newCust]);
      setCustomerId(newCust.id);
      setCustomerError('');
      setQuery('');
      setShowQuickCustomer(false);
      setQuickFullName('');
      setQuickPhone('');
      setQuickIdentityNo('');
      setQuickEmail('');
    } catch (err: unknown) {
      if (err instanceof DepositContractApiError) {
        if (err.status === 401 && onSessionExpired) {
          onSessionExpired();
          return;
        }
        setQuickCustomerError(err.message);
      } else {
        setQuickCustomerError('Không thể tạo khách thuê. Vui lòng thử lại.');
      }
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (submitting || showQuickCustomer || loadingData || loadFailed) return;
    if (!customerId) {
      setCustomerError('Vui lòng chọn một khách thuê từ danh sách.');
      document.getElementById('customer-select')?.focus();
      return;
    }
    if (!originalRoom && !selectedRoom) {
      setRoomError('Vui lòng chọn phòng đặt cọc từ danh sách.');
      document.getElementById('room-select')?.focus();
      return;
    }
    if (typeof amountRequired !== 'number' || !Number.isSafeInteger(amountRequired) || amountRequired <= 0) {
      setAmountTouched(true);
      focusField('amount-required');
      return;
    }
    const startError = dateInputError(reservedInput.current!, 'Ngày đặt cọc');
    const endError = dateInputError(moveInInput.current!, 'Ngày dự kiến nhận phòng');
    if (startError || endError || moveInError) {
      setDateErrors({ reservedFrom: startError, moveInDate: endError });
      focusField(startError ? 'reserved-from' : 'move-in-date');
      return;
    }

    try {
      setSubmitting(true);
      if (isEditing && contractToEdit) {
        if (customerId !== contractToEdit.customerId && !window.confirm(
          'Đổi khách thuê đại diện sẽ thay thông tin khách trên hợp đồng bằng hồ sơ vừa chọn. Bạn xác nhận thay đổi?'
        )) return;
        const updateInput: UpdateDepositContractInput = {
          customerId,
          roomId,
          reservedFrom,
          amountRequired,
          moveInDate,
          note: note.trim() || undefined,
        };
        const updated = await updateDepositContract(contractToEdit.id, updateInput);
        onSuccess(updated);
      } else {
        const depositPayment = recordDepositNow ? cashForm.buildPayload() : undefined;
        if (recordDepositNow && !depositPayment) {
          return;
        }
        const createInput: CreateDepositContractInput = {
          customerId,
          roomId,
          reservedFrom,
          amountRequired,
          moveInDate,
          note: note.trim() || undefined,
          ...(depositPayment ? { depositPayment } : {}),
        };
        const created = await createDepositContract(createInput);
        onSuccess(created);
      }
      if (isEditing) onClose();
    } catch (err: unknown) {
      if (err instanceof DepositContractApiError) {
        const dateMessage = err.fieldErrors.moveInDate || (err.message === dateOrderMessage ? err.message : '');
        if (dateMessage || err.fieldErrors.reservedFrom) {
          setDateErrors({ reservedFrom: err.fieldErrors.reservedFrom, moveInDate: dateMessage });
          focusField(err.fieldErrors.reservedFrom ? 'reserved-from' : 'move-in-date');
          return;
        }
        const fieldMessage = err.fieldErrors.amountRequired || (err.message === positiveAmountMessage ? err.message : '');
        if (fieldMessage) {
          setServerAmountError(fieldMessage);
          focusField('amount-required');
          return;
        }
        setErrorMessage(err.message);
        if (err.status === 409 && !originalRoom) {
          setLoadingData(true);
          try {
            const available = await getAvailableRoomsForDeposit();
            setRooms(available);
            if (!available.some(room => room.id === roomId)) {
              setRoomId('');
              setRoomError('Phòng vừa chọn không còn trống. Vui lòng chọn phòng khác.');
            }
          } catch {
            setLoadFailed(true);
          } finally {
            setLoadingData(false);
          }
        }
      } else {
        setErrorMessage('Đã xảy ra lỗi không xác định. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="contract-modal-backdrop" onClick={onClose}>
      <div className="contract-modal" onClick={(e) => e.stopPropagation()}>
        <div className="contract-modal-header">
          <h2>{isEditing ? `Chỉnh sửa hợp đồng cọc: ${contractToEdit?.contractNumber}` : 'Tạo hợp đồng đặt cọc mới'}</h2>
          <button type="button" className="contract-modal-close" onClick={onClose} aria-label="Đóng">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div className="contract-modal-body">
            {errorMessage && <div className="error-banner">{errorMessage}</div>}

            {/* Khách thuê */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label htmlFor="customer-select" style={{ marginBottom: 0 }}>Khách thuê đại diện (*)</label>
                {!showQuickCustomer && (
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'var(--color-accent-primary)', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}
                    disabled={loadingData || loadFailed || submitting} onClick={openQuick}
                  >
                    + Thêm khách mới
                  </button>
                )}
              </div>

              {showQuickCustomer ? (
                <div style={{ padding: '12px', background: 'var(--color-paper-2)', border: '1px solid var(--color-rule-2)', borderRadius: '6px', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <strong style={{ fontSize: '13px', color: 'var(--color-ink)' }}>Thêm nhanh khách thuê mới</strong>
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', color: 'var(--color-muted)' }}
                      onClick={cancelQuick}
                      disabled={quickSaving}
                    >
                      &times;
                    </button>
                  </div>
                  {quickCustomerError && (
                    <div style={{ color: 'var(--color-error)', fontSize: '12px', marginBottom: '8px', padding: '6px 8px', background: 'var(--color-error-wash)', borderRadius: '4px' }}>
                      {quickCustomerError}
                    </div>
                  )}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                    <div>
                      <label htmlFor="quick-fullname" style={{ fontSize: '12px', fontWeight: 500, display: 'block', marginBottom: '2px' }}>Họ và tên (*)</label>
                      <input
                        id="quick-fullname"
                        type="text"
                        placeholder="VD: Nguyễn Văn A"
                        value={quickFullName}
                        onChange={(e) => setQuickFullName(e.target.value)}
                        style={{ width: '100%', padding: '6px 8px', fontSize: '13px', borderRadius: '4px', border: '1px solid var(--color-rule-2)' }}
                        disabled={quickSaving}
                        autoFocus
                      />
                    </div>
                    <div>
                      <label htmlFor="quick-phone" style={{ fontSize: '12px', fontWeight: 500, display: 'block', marginBottom: '2px' }}>Số điện thoại</label>
                      <input
                        id="quick-phone"
                        type="tel"
                        placeholder="VD: 0912345678"
                        value={quickPhone}
                        onChange={(e) => setQuickPhone(e.target.value)}
                        style={{ width: '100%', padding: '6px 8px', fontSize: '13px', borderRadius: '4px', border: '1px solid var(--color-rule-2)' }}
                        disabled={quickSaving}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
                    <div>
                      <label htmlFor="quick-identity" style={{ fontSize: '12px', fontWeight: 500, display: 'block', marginBottom: '2px' }}>Số <abbr title="Căn cước công dân">CCCD</abbr> / <abbr title="Chứng minh nhân dân">CMND</abbr></label>
                      <input
                        id="quick-identity"
                        type="text"
                        placeholder="VD: 079201001234"
                        value={quickIdentityNo}
                        onChange={(e) => setQuickIdentityNo(e.target.value)}
                        style={{ width: '100%', padding: '6px 8px', fontSize: '13px', borderRadius: '4px', border: '1px solid var(--color-rule-2)' }}
                        disabled={quickSaving}
                      />
                    </div>
                    <div>
                      <label htmlFor="quick-email" style={{ fontSize: '12px', fontWeight: 500, display: 'block', marginBottom: '2px' }}>Email</label>
                      <input
                        id="quick-email"
                        type="email"
                        placeholder="VD: khachthue@gmail.com"
                        value={quickEmail}
                        onChange={(e) => setQuickEmail(e.target.value)}
                        style={{ width: '100%', padding: '6px 8px', fontSize: '13px', borderRadius: '4px', border: '1px solid var(--color-rule-2)' }}
                        disabled={quickSaving}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <button
                      type="button"
                      aria-label="Hủy thêm khách"
                      className="contract-action-btn"
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                      onClick={cancelQuick}
                      disabled={quickSaving}
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      className="contract-action-btn btn-primary"
                      style={{ padding: '4px 12px', fontSize: '12px' }}
                      onClick={handleQuickCreateCustomer}
                      disabled={quickSaving || !quickFullName.trim()}
                    >
                      {quickSaving ? 'Đang lưu...' : 'Lưu & Chọn'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <CustomerSearchCombobox id="customer-select" customers={customers}
                    selected={contractToEdit && customerId === contractToEdit.customerId ? {
                      id: customerId,
                      fullName: contractToEdit.partySnapshot?.customerName || 'Thiếu thông tin khi lập',
                      phone: contractToEdit.partySnapshot?.phone,
                      identityNo: contractToEdit.partySnapshot?.identityNo,
                    } : customers.find(c => c.id === customerId)}
                    query={query} onQuery={setQuery} onAdd={openQuick}
                    disabled={loadingData || loadFailed || submitting}
                    onSelect={id => { setCustomerId(id); setCustomerError(''); }} />
                  {loadingData && <small role="status">Đang tải khách thuê và phòng…</small>}
                  {loadFailed && <div role="alert">Không tải được khách thuê hoặc phòng.{' '}
                    <button type="button" className="contract-action-btn" onClick={() => setRetry(n => n + 1)}>Thử lại</button>
                  </div>}
                  {customerError && <small role="alert">{customerError}</small>}
                </>
              )}
            </div>

            {/* Phòng đặt cọc */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="room-select">Phòng đặt cọc (*)</label>
                {previousRoom && (previousRoom.id === contractToEdit?.roomId || rooms.some(r => r.id === previousRoom.id)) &&
                  <button type="button" className="prop-link-action" disabled={submitting} onClick={cancelRoomChange}>
                    Hủy đổi phòng
                  </button>}
              </div>
              {originalRoom ? (
                <button id="room-select" type="button" className="rs-card" disabled={submitting || loadingData}
                  onClick={() => handleRoomChange()}>
                  <span className="rs-line"><strong>{contractToEdit.roomCode} · {contractToEdit.roomName}</strong><b>Đổi phòng</b></span>
                  {contractToEdit.buildingName} · Tầng {contractToEdit.floorLevel}
                </button>
              ) : (
                <RoomSearchCombobox rooms={rooms} selected={selectedRoom} disabled={loadingData || loadFailed || submitting}
                  onSelect={handleRoomChange} onReload={() => setRetry(n => n + 1)} />
              )}
              {roomError && <small role="alert">{roomError}</small>}
            </div>

            {/* Tiền cọc yêu cầu */}
            <div className="form-group">
              <label htmlFor="amount-required">Số tiền cọc yêu cầu (VNĐ) (*)</label>
              <input
                id="amount-required"
                type="text"
                inputMode="numeric"
                placeholder="Ví dụ: 3.000.000"
                value={formatVndInput(amountDigits)}
                aria-invalid={!!amountError}
                aria-describedby={amountError ? 'deposit-amount-error' : undefined}
                onBlur={() => setAmountTouched(true)}
                onChange={e => {
                  const input = e.currentTarget;
                  const raw = input.value;
                  // The shared VND parser strips signs. Keep negatives invalid even when pasted.
                  const sign = /[-−–—]/.test(raw) ? '-' : '';
                  const digits = sign + parseVndInput(raw);
                  setAmountTouched(true);
                  setManualAmount(digits !== '');
                  setAmountDigits(digits);
                  const before = parseVndInput(raw.slice(0, input.selectionStart ?? raw.length));
                  const formatted = formatVndInput(digits);
                  const caret = sign.length + caretOffsetForDigitCount(formatted, before.length);
                  requestAnimationFrame(() => {
                    if (document.activeElement === input && input.value === formatted) {
                      input.setSelectionRange(caret, caret);
                    }
                  });
                }}
                required
              />
              {amountError && <small id="deposit-amount-error" role="alert">{amountError}</small>}
              {suggestion > 0 && suggestion !== amountRequired && <div className="rs-suggestion">
                Cọc gợi ý của phòng là {suggestion.toLocaleString('vi-VN')} đ.{' '}
                <button type="button" className="prop-link-action" disabled={submitting}
                  onClick={() => { setAmountDigits(String(suggestion)); setManualAmount(false); }}>Áp dụng</button>
              </div>}
            </div>

            {/* Thời gian cọc và nhận phòng */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="reserved-from">Ngày đặt cọc (*)</label>
                <input
                  id="reserved-from"
                  ref={reservedInput}
                  type="date"
                  value={reservedFrom}
                  aria-invalid={!!dateErrors.reservedFrom}
                  aria-describedby={dateErrors.reservedFrom ? 'reserved-from-error' : undefined}
                  onChange={e => {
                    setReservedFrom(e.target.value);
                    setDateErrors(previous => ({ ...previous, reservedFrom: undefined,
                      moveInDate: previous.moveInDate === dateOrderMessage ? undefined : previous.moveInDate }));
                  }}
                  onBlur={e => {
                    const error = dateInputError(e.currentTarget, 'Ngày đặt cọc');
                    setDateErrors(previous => ({ ...previous, reservedFrom: error }));
                  }}
                  required
                />
                {dateErrors.reservedFrom && <small id="reserved-from-error" role="alert">{dateErrors.reservedFrom}</small>}
              </div>

              <div className="form-group">
                <label htmlFor="move-in-date">Ngày dự kiến nhận phòng (*)</label>
                <input
                  id="move-in-date"
                  ref={moveInInput}
                  type="date"
                  value={moveInDate}
                  aria-invalid={!!moveInError}
                  aria-describedby={moveInError ? 'move-in-date-error' : undefined}
                  onChange={e => {
                    setMoveInDate(e.target.value);
                    setDateErrors(previous => ({ ...previous, moveInDate: undefined }));
                  }}
                  onBlur={e => {
                    const error = dateInputError(e.currentTarget, 'Ngày dự kiến nhận phòng');
                    setDateErrors(previous => ({ ...previous, moveInDate: error }));
                  }}
                  required
                />
                {moveInError && <small id="move-in-date-error" role="alert">{moveInError}</small>}
              </div>
            </div>

            {/* Ghi chú */}
            <div className="form-group">
              <label htmlFor="contract-note">Ghi chú bổ sung</label>
              <textarea
                id="contract-note"
                rows={2}
                placeholder="Ví dụ: Giữ phòng tối đa 7 ngày, kèm 1 xe máy..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {!isEditing && (
              <div className="uc59-toggle-box">
                <label className="uc59-toggle-label">
                  <input
                    type="checkbox"
                    checked={recordDepositNow}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRecordDepositNow(checked);
                      if (checked && typeof amountRequired === 'number' && amountRequired > 0) {
                        cashForm.setAmountInput(String(Math.round(amountRequired)));
                      }
                    }}
                    disabled={submitting}
                  />
                  Ghi nhận thu tiền cọc ngay vào Sổ thu chi (UC59)
                </label>
                {recordDepositNow && <DepositCashFields form={cashForm} isRefund={false} disabled={submitting} />}
              </div>
            )}
          </div>

          <div className="contract-modal-footer">
            <button type="button" className="contract-action-btn" onClick={onClose} disabled={submitting}>
              Hủy
            </button>
            <button type="submit" className="contract-action-btn btn-primary" disabled={submitting || showQuickCustomer || loadingData || loadFailed}>
              {submitting ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Xác nhận tạo hợp đồng'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

