import React, { useState, useEffect, useMemo } from 'react';
import type {
  AvailableCustomerForRental,
  AvailableRoomForRental,
  RentalContract,
} from '../../types/rentalContract';
import type { AvailableRoomForDeposit } from '../../types/depositContract';
import {
  rentalContractApi,
  RentalContractApiError,
} from '../../services/rentalContractApi';
import { quickCreateCustomer } from '../../services/depositContractApi';
import { useDepositCashForm } from '../../hooks/useDepositCashForm';
import { formatDateDisplay } from '../../utils/customerValidation';
import { searchTerm } from '../../utils/customerSearch';
import { DepositCashFields } from './DepositCashFields';
import { CustomerSearchCombobox } from './CustomerSearchCombobox';
import { RoomSearchCombobox } from './RoomSearchCombobox';
import { toIsoDate } from '../../utils/contractDate';
import { ContractDateInput } from './ContractDateInput';
import { VndMoneyInput } from './VndMoneyInput';
import './contracts.css';

interface CreateRentalContractModalProps {
  isOpen: boolean;
  initialRoomId?: string;
  onClose: () => void;
  onSuccess: (savedContract: RentalContract) => void;
  onSessionExpired?: () => void;
}

function normalizeRentalRoom(room: AvailableRoomForRental): AvailableRoomForDeposit {
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    buildingId: room.buildingId ?? '',
    buildingName: room.buildingName ?? '',
    floorId: room.floorId ?? '',
    floorLevel: room.floorLevel ?? 0,
    area: room.area ?? 0,
    defaultRent: room.defaultRent ?? 0,
    defaultDeposit: room.defaultDeposit ?? 0,
    status: room.status,
  };
}

function parseAmountDigits(digits: string): number | '' {
  if (digits === '' || digits === '-') return '';
  return Number(digits);
}

export const CreateRentalContractModal: React.FC<CreateRentalContractModalProps> = ({
  isOpen,
  initialRoomId,
  onClose,
  onSuccess,
  onSessionExpired,
}) => {
  const [customers, setCustomers] = useState<AvailableCustomerForRental[]>([]);
  const [rooms, setRooms] = useState<AvailableRoomForRental[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const [customerId, setCustomerId] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [roomId, setRoomId] = useState('');
  const [rentDigits, setRentDigits] = useState('');
  const [depositDigits, setDepositDigits] = useState('');
  const [startDateText, setStartDateText] = useState('');
  const [endDateText, setEndDateText] = useState('');
  const [dateErrors, setDateErrors] = useState<{ startDate?: string; endDate?: string }>({});
  const [cycleMonths, setCycleMonths] = useState<number>(1);
  const [billingAnchor, setBillingAnchor] = useState<number>(1);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recordDepositNow, setRecordDepositNow] = useState(false);

  const rent = parseAmountDigits(rentDigits);
  const depositRequired = parseAmountDigits(depositDigits);
  const startDate = toIsoDate(startDateText);
  const endDate = toIsoDate(endDateText);

  const normalizedRooms = useMemo(() => rooms.map(normalizeRentalRoom), [rooms]);
  const selectedRoom = useMemo(
    () => normalizedRooms.find((r) => r.id === roomId),
    [normalizedRooms, roomId]
  );

  const cashForm = useDepositCashForm({
    active: isOpen && recordDepositNow,
    mode: 'RENTAL_RECEIPT',
    defaultAmount: typeof depositRequired === 'number' ? depositRequired : undefined,
    maxAmount: typeof depositRequired === 'number' ? depositRequired : undefined,
  });

  // Quick Customer Create State
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickFullName, setQuickFullName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickIdentityNo, setQuickIdentityNo] = useState('');
  const [quickEmail, setQuickEmail] = useState('');
  const [quickCustomerError, setQuickCustomerError] = useState<string | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);

  const openQuickCustomer = () => {
    const term = searchTerm(customerQuery);
    setQuickPhone(/^0\d{9}$/.test(term) ? term : '');
    setQuickFullName(/^\p{L}[\p{L}\p{M}\s.'’-]*$/u.test(customerQuery.trim()) ? customerQuery.trim() : '');
    setQuickIdentityNo('');
    setQuickEmail('');
    setQuickCustomerError(null);
    setShowQuickCustomer(true);
  };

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

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const nextYear = new Date(today);
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    const nextYearStr = nextYear.toISOString().split('T')[0];

    void Promise.resolve().then(() => {
      if (!active) return;
      setCustomerId('');
      setCustomerQuery('');
      setRoomId('');
      setRentDigits('');
      setDepositDigits('');
      setStartDateText(formatDateDisplay(todayStr));
      setEndDateText(formatDateDisplay(nextYearStr));
      setDateErrors({});
      setCycleMonths(1);
      setBillingAnchor(today.getDate());
      setErrorMessage(null);
      setLoadFailed(false);
      setCustomers([]);
      setRooms([]);
      setLoadingData(true);
    });

    Promise.all([
      rentalContractApi.getAvailableCustomers(),
      rentalContractApi.getAvailableRooms(),
    ])
      .then(([custList, roomList]) => {
        if (!active) return;
        setCustomers(custList);
        setRooms(roomList);
        if (initialRoomId) {
          const room = roomList.find((item) => item.id === initialRoomId);
          if (room) {
            setRoomId(room.id);
            if (room.defaultRent && room.defaultRent > 0) setRentDigits(String(Math.round(room.defaultRent)));
            const deposit = room.defaultDeposit && room.defaultDeposit > 0 ? room.defaultDeposit : room.defaultRent;
            if (deposit && deposit > 0) setDepositDigits(String(Math.round(deposit)));
          } else {
            setErrorMessage('Phòng đã chọn không còn khả dụng. Vui lòng chọn phòng khác.');
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadFailed(true);
        if (initialRoomId) setErrorMessage('Không thể tải danh sách phòng khả dụng. Vui lòng thử lại.');
        console.error('Lỗi khi tải dữ liệu khởi tạo hợp đồng thuê:', err);
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialRoomId, retryCount]);

  const handleStartDateChange = (newText: string) => {
    setStartDateText(newText);
    setDateErrors((prev) => ({ ...prev, startDate: undefined }));
    const newStartIso = toIsoDate(newText);
    if (!newStartIso) return;

    const parts = newStartIso.split('-');
    const day = parseInt(parts[2], 10);
    if (!isNaN(day) && day >= 1 && day <= 31) {
      setBillingAnchor(day);
    }

    if (endDate && endDate <= newStartIso) {
      const next = new Date(newStartIso);
      next.setFullYear(next.getFullYear() + 1);
      setEndDateText(formatDateDisplay(next.toISOString().split('T')[0]));
      setDateErrors((prev) => ({ ...prev, endDate: undefined }));
    }
  };

  const handleRoomSelect = (selected?: AvailableRoomForDeposit) => {
    setRoomId(selected?.id ?? '');
    if (selected) {
      if (selected.defaultRent > 0) {
        setRentDigits(String(Math.round(selected.defaultRent)));
      }
      if (selected.defaultDeposit > 0) {
        setDepositDigits(String(Math.round(selected.defaultDeposit)));
      } else if (selected.defaultRent > 0) {
        setDepositDigits(String(Math.round(selected.defaultRent)));
      }
    }
  };

  const handleQuickCreateCustomer = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!quickFullName.trim() || !quickPhone.trim()) {
      setQuickCustomerError('Họ tên và số điện thoại là bắt buộc');
      return;
    }

    try {
      setQuickSaving(true);
      setQuickCustomerError(null);
      const newCust = await quickCreateCustomer({
        fullName: quickFullName.trim(),
        phone: quickPhone.trim(),
        identityNo: quickIdentityNo.trim() || undefined,
        email: quickEmail.trim() || undefined,
      });

      const converted: AvailableCustomerForRental = {
        id: newCust.id,
        fullName: newCust.fullName,
        phone: newCust.phone || '',
        identityNo: newCust.identityNo,
        email: newCust.email,
      };

      setCustomers((prev) => [converted, ...prev]);
      setCustomerId(newCust.id);
      setCustomerQuery('');
      setShowQuickCustomer(false);
      setQuickFullName('');
      setQuickPhone('');
      setQuickIdentityNo('');
      setQuickEmail('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi tạo nhanh khách thuê';
      setQuickCustomerError(msg);
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!customerId) {
      setErrorMessage('Vui lòng chọn khách thuê đại diện');
      return;
    }
    if (!roomId) {
      setErrorMessage('Vui lòng chọn phòng cần thuê');
      return;
    }
    if (rent === '' || Number(rent) <= 0) {
      setErrorMessage('Giá thuê phòng hàng tháng phải lớn hơn 0');
      return;
    }
    if (depositRequired === '' || Number(depositRequired) < 0) {
      setErrorMessage('Tiền cọc cam kết không được âm');
      return;
    }
    if (!startDate || !endDate) {
      setErrorMessage('Vui lòng nhập ngày bắt đầu và kết thúc thuê hợp lệ (dd/mm/yyyy)');
      return;
    }
    if (endDate <= startDate) {
      setErrorMessage('Ngày kết thúc thuê phải sau ngày bắt đầu thuê');
      return;
    }
    if (cycleMonths < 1) {
      setErrorMessage('Chu kỳ thanh toán phải từ 1 tháng trở lên');
      return;
    }

    const depositPayment = recordDepositNow ? cashForm.buildPayload() : undefined;
    if (recordDepositNow && !depositPayment) {
      return;
    }

    try {
      setSubmitting(true);
      const response = await rentalContractApi.createRentalContract({
        customerId,
        roomId,
        rent: Number(rent),
        depositRequired: Number(depositRequired),
        startDate,
        endDate,
        cycleMonths,
        billingAnchor,
        ...(depositPayment ? { depositPayment } : {}),
      });

      onSuccess(response);
      onClose();
    } catch (err) {
      if (err instanceof RentalContractApiError) {
        if (err.status === 401 && onSessionExpired) {
          onSessionExpired();
          return;
        }
        setErrorMessage(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra khi tạo hợp đồng thuê';
        setErrorMessage(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const endDateOrderError =
    startDate && endDate && endDate <= startDate
      ? 'Ngày kết thúc thuê phải sau ngày bắt đầu thuê'
      : dateErrors.endDate;

  return (
    <div className="contract-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="contract-modal" onClick={(e) => e.stopPropagation()}>
        <div className="contract-modal-header">
          <div>
            <h2>Lập hợp đồng thuê mới</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--color-muted)', fontSize: '13px' }}>
              Lập hợp đồng thuê phòng trực tiếp cho khách thuê
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Đóng">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="contract-modal-body">
            {errorMessage && (
              <div className="error-banner" style={{ marginBottom: '16px' }} role="alert">
                {errorMessage}
              </div>
            )}

            {/* Khách thuê */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="rental-customer-select" className="form-label required">
                  Khách thuê đại diện (*)
                </label>
                <button
                  type="button"
                  onClick={() => (showQuickCustomer ? setShowQuickCustomer(false) : openQuickCustomer())}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-accent-primary, #b91c1c)',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  {showQuickCustomer ? '✕ Thu gọn' : '+ Thêm nhanh khách mới'}
                </button>
              </div>

              {showQuickCustomer ? (
                <div
                  style={{
                    background: '#f9fafb',
                    padding: '12px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px dashed var(--color-rule)',
                    marginBottom: '12px',
                  }}
                >
                  <p style={{ margin: '0 0 8px', fontSize: '13px', fontWeight: 600 }}>Tạo nhanh hồ sơ khách thuê</p>
                  {quickCustomerError && (
                    <div style={{ color: '#dc2626', fontSize: '12px', marginBottom: '8px' }}>
                      {quickCustomerError}
                    </div>
                  )}
                  <div className="form-row" style={{ marginBottom: '8px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Họ và tên *"
                        value={quickFullName}
                        onChange={(e) => setQuickFullName(e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Số điện thoại *"
                        value={quickPhone}
                        onChange={(e) => setQuickPhone(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-row" style={{ marginBottom: '8px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="CCCD/CMND (tùy chọn)"
                        value={quickIdentityNo}
                        onChange={(e) => setQuickIdentityNo(e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <input
                        type="email"
                        className="form-control"
                        placeholder="Email (tùy chọn)"
                        value={quickEmail}
                        onChange={(e) => setQuickEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="contract-action-btn btn-primary"
                    onClick={handleQuickCreateCustomer}
                    disabled={quickSaving}
                    style={{ fontSize: '12px', padding: '6px 12px' }}
                  >
                    {quickSaving ? 'Đang lưu...' : 'Lưu và chọn khách này'}
                  </button>
                </div>
              ) : (
                <>
                  <CustomerSearchCombobox
                    id="rental-customer-select"
                    customers={customers}
                    selected={customers.find((c) => c.id === customerId)}
                    query={customerQuery}
                    disabled={loadingData || loadFailed || submitting}
                    onQuery={setCustomerQuery}
                    onSelect={setCustomerId}
                    onAdd={openQuickCustomer}
                  />
                  {loadingData && <small role="status">Đang tải khách thuê và phòng…</small>}
                  {loadFailed && (
                    <div role="alert">
                      Không tải được khách thuê hoặc phòng.{' '}
                      <button
                        type="button"
                        className="contract-action-btn"
                        onClick={() => setRetryCount((n) => n + 1)}
                      >
                        Thử lại
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Phòng thuê */}
            <div className="form-group">
              <label htmlFor="room-select" className="form-label required">
                Phòng thuê (*)
              </label>
              <RoomSearchCombobox
                rooms={normalizedRooms}
                selected={selectedRoom}
                priceDisplay="rent"
                disabled={loadingData || loadFailed || submitting}
                onSelect={handleRoomSelect}
                onReload={() => setRetryCount((n) => n + 1)}
              />
            </div>

            {/* Giá thuê và Tiền cọc */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="rental-rent-input" className="form-label required">
                  Giá thuê thỏa thuận (VNĐ/tháng) (*)
                </label>
                <VndMoneyInput
                  id="rental-rent-input"
                  value={rentDigits}
                  placeholder="Ví dụ: 4.500.000"
                  required
                  disabled={submitting}
                  onChange={setRentDigits}
                />
              </div>

              <div className="form-group">
                <label htmlFor="rental-deposit-input" className="form-label required">
                  Tiền cọc cam kết HĐ (VNĐ) (*)
                </label>
                <VndMoneyInput
                  id="rental-deposit-input"
                  value={depositDigits}
                  placeholder="Ví dụ: 4.500.000"
                  required
                  disabled={submitting}
                  onChange={setDepositDigits}
                />
              </div>
            </div>

            {/* Ngày bắt đầu và kết thúc */}
            <div className="form-row">
              <ContractDateInput
                id="rental-start-date"
                label="Ngày bắt đầu thuê"
                value={startDateText}
                disabled={submitting}
                error={dateErrors.startDate}
                onChange={handleStartDateChange}
                onBlur={(err) => setDateErrors((prev) => ({ ...prev, startDate: err }))}
              />

              <ContractDateInput
                id="rental-end-date"
                label="Ngày kết thúc thuê"
                value={endDateText}
                min={startDate || undefined}
                disabled={submitting}
                error={endDateOrderError}
                onChange={(val) => {
                  setEndDateText(val);
                  setDateErrors((prev) => ({ ...prev, endDate: undefined }));
                }}
                onBlur={(err) => setDateErrors((prev) => ({ ...prev, endDate: err }))}
              />
            </div>

            {/* Chu kỳ thanh toán và Ngày chốt hóa đơn */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="rental-cycle-months" className="form-label required">
                  Chu kỳ thanh toán (*)
                </label>
                <select
                  id="rental-cycle-months"
                  className="form-control"
                  value={cycleMonths}
                  onChange={(e) => setCycleMonths(Number(e.target.value))}
                  required
                >
                  <option value={1}>1 tháng / lần</option>
                  <option value={2}>2 tháng / lần</option>
                  <option value={3}>3 tháng / lần</option>
                  <option value={6}>6 tháng / lần</option>
                  <option value={12}>12 tháng (1 năm) / lần</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="rental-billing-anchor" className="form-label required">
                  Ngày chốt hóa đơn (*)
                </label>
                <select
                  id="rental-billing-anchor"
                  className="form-control"
                  value={billingAnchor}
                  onChange={(e) => setBillingAnchor(Number(e.target.value))}
                  required
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                    <option key={day} value={day}>
                      Ngày {day} hàng tháng
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {Number(depositRequired) > 0 && (
              <div className="uc59-toggle-box">
                <label className="uc59-toggle-label">
                  <input
                    type="checkbox"
                    checked={recordDepositNow}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRecordDepositNow(checked);
                      if (checked && typeof depositRequired === 'number' && depositRequired > 0) {
                        cashForm.setAmountInput(String(Math.round(depositRequired)));
                      }
                    }}
                    disabled={submitting}
                  />
                  Ghi nhận thu tiền cọc ngay vào Sổ thu chi
                </label>
                {recordDepositNow && <DepositCashFields form={cashForm} isRefund={false} disabled={submitting} />}
              </div>
            )}
          </div>

          <div className="contract-modal-footer">
            <button
              type="button"
              className="contract-action-btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="contract-action-btn btn-primary"
              disabled={submitting || loadingData}
            >
              {submitting ? 'Đang tạo hợp đồng...' : 'Xác nhận tạo HĐ thuê'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
