import { useEffect, useId, useRef, useState } from 'react';
import type { RentalContract, RentalContractRoute, RentalOverview, RentalStatus } from '../../types/rentalContract';
import { buildRentalContractUrl } from '../../utils/rentalContractNavigation';
import { formatDateDisplay } from '../../utils/customerValidation';
import { toIsoDate } from '../../utils/contractDate';
import './depositGrid.css';
import './rentalGrid.css';

const statusLabels: Record<RentalStatus, string> = {
  ACTIVE: 'Đang hiệu lực',
  DRAFT: 'Nháp',
  TERMINATED: 'Đã thanh lý',
};

const sortOptions = {
  createdAt: 'Ngày tạo',
  endDate: 'Ngày hết hạn',
  rent: 'Giá thuê',
  depositRequired: 'Tiền cọc',
};

const money = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

type Action = (contract: RentalContract) => void;

interface RentalGridProps {
  result?: RentalOverview;
  route: RentalContractRoute;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onNavigate: (url: string) => void;
  onDetail: Action;
  onEdit: Action;
  onExport: Action;
  onExtend: Action;
  onTransfer: Action;
  onHandover: Action;
  onMoveOut: Action;
  onTerminate: Action;
  onRecordDeposit: Action;
}

function ExpiryCell({ contract, today }: { contract: RentalContract; today?: string }) {
  const days = today && contract.status === 'ACTIVE' && contract.endDate
    ? Math.round((Date.parse(contract.endDate) - Date.parse(today)) / 86400000)
    : NaN;
  const note = Number.isNaN(days)
    ? ''
    : days < 0
      ? `Quá ${-days} ngày`
      : days === 0
        ? 'Hôm nay'
        : days === 1
          ? 'Ngày mai'
          : days <= 30
            ? `Còn ${days} ngày`
            : '';

  return (
    <>
      <span style={{ whiteSpace: 'nowrap' }}>{formatDateDisplay(contract.endDate)}</span>
      {note && (
        <small className={days < 0 ? 'dg-late' : days <= 7 ? 'dg-soon' : ''}>
          {note}
        </small>
      )}
    </>
  );
}

function RowActions({ contract, props }: { contract: RentalContract; props: RentalGridProps }) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const isActive = contract.status === 'ACTIVE';
  const isDraft = contract.status === 'DRAFT';
  const balance = props.result?.balances?.[contract.id];
  const held = balance ? balance.received - balance.refunded : 0;
  const roomCode = contract.roomCode || contract.currentRoomCode || '';

  return (
    <>
      <button
        className="contract-action-btn"
        type="button"
        popoverTarget={id}
        aria-label={`Thao tác ${contract.contractNumber}`}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const el = menu.current;
          if (!el) return;
          const above = window.innerHeight - rect.bottom < 320 && rect.top > window.innerHeight - rect.bottom;
          Object.assign(el.style, {
            left: `${Math.max(8, rect.right - 220)}px`,
            top: `${above ? rect.top - 4 : rect.bottom + 4}px`,
            maxHeight: `${Math.max(80, (above ? rect.top : window.innerHeight - rect.bottom) - 12)}px`,
            transform: above ? 'translateY(-100%)' : '',
          });
        }}
      >
        Thao tác
      </button>
      <div
        id={id}
        ref={menu}
        popover="auto"
        className="dg-menu"
        onClick={() => menu.current?.hidePopover?.()}
      >
        <strong>
          {roomCode ? `${roomCode} · ` : ''}
          {contract.customerName || contract.contractNumber}
        </strong>
        <button type="button" onClick={() => props.onDetail(contract)}>Xem chi tiết</button>
        <button type="button" onClick={() => props.onExport(contract)}>Xuất hợp đồng</button>
        {isActive && contract.depositRequired > 0 && held < contract.depositRequired && (
          <button type="button" onClick={() => props.onRecordDeposit(contract)}>Thu tiền cọc</button>
        )}
        {isActive && <button type="button" onClick={() => props.onHandover(contract)}>Bàn giao nhận phòng</button>}
        {isActive && <button type="button" onClick={() => props.onMoveOut(contract)}>Bàn giao trả phòng</button>}
        {isActive && <button type="button" onClick={() => props.onExtend(contract)}>Gia hạn hợp đồng</button>}
        {isActive && <button type="button" onClick={() => props.onTransfer(contract)}>Chuyển phòng</button>}
        {(isActive || isDraft) && (
          <button type="button" onClick={() => props.onEdit(contract)}>Chỉnh sửa</button>
        )}
        {isActive && (
          <button type="button" className="dg-late" onClick={() => props.onTerminate(contract)}>
            Thanh lý hợp đồng
          </button>
        )}
      </div>
    </>
  );
}

function SearchBox({ initial, submit }: { initial: string; submit: (value: string) => void }) {
  const [text, setText] = useState(initial);
  const [lastQuery, setLastQuery] = useState(initial);
  if (initial !== lastQuery) {
    setLastQuery(initial);
    if (initial !== text.trim()) setText(initial);
  }

  useEffect(() => {
    if (initial === text.trim()) return;
    const timer = window.setTimeout(() => submit(text.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [text, initial, submit]);

  return (
    <input
      type="search"
      aria-label="Tìm hợp đồng thuê"
      placeholder="Tìm mã hợp đồng, phòng, tên khách, số điện thoại"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') submit(text.trim());
      }}
    />
  );
}

function CompactDateFilter({
  label,
  isoValue,
  min,
  max,
  onChange,
}: {
  label: string;
  isoValue: string;
  min?: string;
  max?: string;
  onChange: (iso: string) => void;
}) {
  const [text, setText] = useState(isoValue ? formatDateDisplay(isoValue) : '');
  const [lastIso, setLastIso] = useState(isoValue);
  if (isoValue !== lastIso) {
    setLastIso(isoValue);
    setText(isoValue ? formatDateDisplay(isoValue) : '');
  }

  const handleText = (rawInput: string) => {
    const raw = rawInput.replace(/\/{2,}/g, '/');
    let next = raw;
    if (/^\d{8}$/.test(raw)) {
      next = `${raw.slice(0, 2)}/${raw.slice(2, 4)}/${raw.slice(4)}`;
    } else if (raw.length > text.length && /^\d{2}(\/\d{2})?$/.test(raw)) {
      next = `${raw}/`;
    }
    setText(next);
    if (!next.trim()) {
      onChange('');
    } else {
      const parsed = toIsoDate(next);
      if (parsed) onChange(parsed);
    }
  };

  return (
    <label className="rg-filter-field">
      <span>{label}</span>
      <span className="rg-date">
        <input
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/yyyy"
          aria-label={label}
          value={text}
          onChange={(e) => handleText(e.target.value)}
        />
        <span className="rg-date-btn">
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M7 3v5M17 3v5M3 10h18" />
          </svg>
          <input
            type="date"
            aria-label={`Mở lịch ${label.toLowerCase()}`}
            value={isoValue}
            min={min}
            max={max}
            onClick={(e) => e.currentTarget.showPicker?.()}
            onChange={(e) => onChange(e.target.value)}
          />
        </span>
      </span>
    </label>
  );
}

export function RentalGrid(props: RentalGridProps) {
  const { route, result, loading, failed, onNavigate } = props;
  const [advanced, setAdvanced] = useState(Boolean(route.payment || route.from || route.to));
  const [resetKey, setResetKey] = useState(0);

  const page = result?.page ?? route.page ?? 0;
  const size = route.size ?? 15;
  const pages = result?.totalPages ?? 0;
  const total = result?.totalElements ?? 0;
  const summary = result?.summary;
  const sort = route.sort || 'createdAt';
  const asc = route.direction === 'asc';

  const change = (patch: Partial<RentalContractRoute>) =>
    onNavigate(buildRentalContractUrl({ ...route, page: 0, ...patch }));

  const reset = () => {
    setResetKey((k) => k + 1);
    onNavigate(buildRentalContractUrl({ size: route.size }));
  };

  const sortBy = (field: string) =>
    change({ sort: field, direction: field === sort && !asc ? 'asc' : 'desc' });

  const renderSortHead = (field: keyof typeof sortOptions, label: string) => (
    <th aria-sort={sort === field ? (asc ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="dg-text" onClick={() => sortBy(field)}>
        {label}
      </button>
    </th>
  );

  const monthlyRent = summary?.monthly_rent ?? summary?.monthlyRent ?? 0;
  const missingDeposit = summary?.missing ?? 0;

  const cards = [
    ['active', 'Đang hiệu lực', summary ? `${money(monthlyRent)}/tháng` : ''],
    ['expiring', 'Sắp hết hạn', 'Trong 30 ngày tới'],
    ['overdue', 'Quá hạn', 'Cần gia hạn hoặc thanh lý'],
    ['outstanding', 'Chưa thu đủ cọc', summary ? `Thiếu ${money(missingDeposit)}` : ''],
  ] as const;

  const visibleStatuses: RentalStatus[] =
    (summary?.draft ?? 0) > 0 || route.status === 'DRAFT'
      ? ['ACTIVE', 'DRAFT', 'TERMINATED']
      : ['ACTIVE', 'TERMINATED'];

  const startPage = Math.max(0, Math.min(page - 2, pages - 5));

  return (
    <section className="dg rg" aria-label="Danh sách hợp đồng thuê" aria-busy={loading}>
      {summary && (
        <div className="dg-cards">
          {cards.map(([key, label, note]) => {
            const isActiveCard = key === 'active';
            const pressed = isActiveCard ? route.status === 'ACTIVE' && !route.focus : route.focus === key;
            const count = summary[key] ?? 0;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={pressed}
                onClick={() =>
                  change({
                    focus: isActiveCard || pressed ? undefined : key,
                    status: isActiveCard && !pressed ? 'ACTIVE' : undefined,
                  })
                }
              >
                <span>{label}</span>
                <strong className={key === 'overdue' && count > 0 ? 'dg-late' : ''}>{count}</strong>
                <small>{note}</small>
              </button>
            );
          })}
        </div>
      )}

      <div className="dg-tools">
        <SearchBox
          key={resetKey}
          initial={route.keyword || ''}
          submit={(value) => change({ keyword: value || undefined })}
        />
        <select
          aria-label="Tòa nhà"
          value={route.buildingId || ''}
          onChange={(e) => change({ buildingId: e.target.value || undefined })}
        >
          <option value="">Tất cả tòa nhà</option>
          {result?.buildings?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="contract-action-btn"
          aria-expanded={advanced}
          onClick={() => setAdvanced((prev) => !prev)}
        >
          Bộ lọc{route.payment || route.from || route.to ? ' đang bật' : ''}
        </button>
        <button type="button" className="contract-action-btn" onClick={reset}>
          Đặt lại
        </button>
      </div>

      {advanced && (
        <div className="rg-filter-panel">
          <label className="rg-filter-field">
            <span>Tình trạng thu cọc</span>
            <select
              aria-label="Tình trạng thu cọc"
              value={route.payment || ''}
              onChange={(e) => change({ payment: e.target.value || undefined })}
            >
              <option value="">Tất cả tình trạng cọc</option>
              <option value="unpaid">Chưa thu cọc</option>
              <option value="partial">Thu cọc một phần</option>
              <option value="paid">Đã thu đủ cọc</option>
              <option value="refunded">Đã hoàn cọc</option>
            </select>
          </label>
          <label className="rg-filter-field">
            <span>Mốc ngày lọc</span>
            <select
              aria-label="Lọc theo mốc ngày"
              value={route.dateField || 'endDate'}
              onChange={(e) => change({ dateField: e.target.value })}
            >
              <option value="endDate">Ngày kết thúc</option>
              <option value="startDate">Ngày bắt đầu</option>
            </select>
          </label>
          <CompactDateFilter
            label="Từ ngày"
            isoValue={route.from || ''}
            max={route.to}
            onChange={(val) => change({ from: val || undefined })}
          />
          <CompactDateFilter
            label="Đến ngày"
            isoValue={route.to || ''}
            min={route.from}
            onChange={(val) => change({ to: val || undefined })}
          />
        </div>
      )}

      {route.from && route.to && route.from > route.to && (
        <span role="alert" className="dg-late">
          Ngày kết thúc phải từ ngày bắt đầu trở đi.
        </span>
      )}

      <div className="dg-bar">
        <div className="dg-tabs">
          <button
            type="button"
            aria-pressed={!route.focus && !route.status}
            onClick={() => change({ status: undefined, focus: undefined })}
          >
            Tất cả {summary?.total ?? ''}
          </button>
          {visibleStatuses.map((statusKey) => (
            <button
              key={statusKey}
              type="button"
              aria-pressed={!route.focus && route.status === statusKey}
              onClick={() => change({ status: statusKey, focus: undefined })}
            >
              {statusLabels[statusKey]} {summary?.[statusKey.toLowerCase()] ?? ''}
            </button>
          ))}
        </div>
        <div className="dg-order">
          <select
            aria-label="Sắp xếp theo"
            value={sort}
            onChange={(e) => change({ sort: e.target.value })}
          >
            {Object.entries(sortOptions).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <button type="button" className="contract-action-btn" onClick={() => sortBy(sort)}>
            {asc ? 'Tăng dần' : 'Giảm dần'}
          </button>
        </div>
      </div>

      {failed ? (
        <div className="dg-empty">
          <button type="button" className="contract-action-btn" onClick={props.onRetry}>
            Thử lại
          </button>
        </div>
      ) : !result?.content.length ? (
        <div className="dg-empty">
          {loading ? (
            'Đang tải hợp đồng thuê…'
          ) : (
            <>
              <p>Không tìm thấy hợp đồng thuê phù hợp.</p>
              <button type="button" className="contract-action-btn" onClick={reset}>
                Xóa bộ lọc
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                {renderSortHead('createdAt', 'Hợp đồng')}
                <th>Phòng</th>
                <th>Khách thuê</th>
                {renderSortHead('rent', 'Giá thuê')}
                {renderSortHead('depositRequired', 'Tiền cọc')}
                {renderSortHead('endDate', 'Hết hạn')}
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {result.content.map((c) => {
                const roomCode = c.roomCode || c.currentRoomCode || 'Chưa xếp';
                const roomName = c.roomName || c.currentRoomName || '';
                const locationText = c.buildingName
                  ? `${c.buildingName}${c.floorLevel != null ? ` · Tầng ${c.floorLevel}` : ''}`
                  : roomName;
                const balance = result.balances?.[c.id];
                const due = balance ? c.depositRequired - balance.received + balance.refunded : 0;
                const depositNote = c.depositRequired <= 0
                  ? 'Không yêu cầu'
                  : !balance
                    ? ''
                    : balance.refunded > 0
                      ? `Đã hoàn ${money(balance.refunded)}`
                      : due <= 0
                        ? 'Đã thu đủ'
                        : balance.received > 0
                          ? `Thiếu ${money(due)}`
                          : 'Chưa thu';

                return (
                  <tr key={c.id}>
                    <td>
                      <button
                        type="button"
                        className="dg-text rg-code"
                        title={c.contractNumber}
                        onClick={() => props.onDetail(c)}
                      >
                        {c.contractNumber}
                      </button>
                      <small style={{ whiteSpace: 'nowrap' }}>
                        Từ {formatDateDisplay(c.startDate)}
                      </small>
                    </td>
                    <td data-label="Phòng">
                      <strong className="rg-ellipsis" title={roomCode}>{roomCode}</strong>
                      {locationText && <small className="rg-ellipsis" title={locationText}>{locationText}</small>}
                    </td>
                    <td data-label="Khách thuê">
                      <strong className="rg-ellipsis" title={c.customerName}>{c.customerName}</strong>
                      {c.customerPhone && <small>{c.customerPhone}</small>}
                    </td>
                    <td className="dg-money" data-label="Giá thuê">
                      <strong style={{ whiteSpace: 'nowrap' }}>
                        {c.currentRent != null ? money(c.currentRent) : '---'}
                      </strong>
                      <small>
                        Kỳ {c.cycleMonths} tháng · Chốt ngày {c.billingAnchor}
                      </small>
                    </td>
                    <td className="dg-money" data-label="Tiền cọc">
                      <strong style={{ whiteSpace: 'nowrap' }}>{money(c.depositRequired || 0)}</strong>
                      {depositNote && (
                        <small className={depositNote.startsWith('Thiếu') || depositNote === 'Chưa thu' ? 'dg-soon' : ''}>
                          {depositNote}
                        </small>
                      )}
                    </td>
                    <td data-label="Hết hạn">
                      <ExpiryCell contract={c} today={result.today} />
                    </td>
                    <td data-label="Trạng thái">
                      <span className={`badge-status-${c.status.toLowerCase()} rg-badge`}>
                        {statusLabels[c.status] || c.status}
                      </span>
                    </td>
                    <td>
                      <RowActions contract={c} props={props} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="dg-foot">
            <span>
              Hiển thị {page * size + 1}–{Math.min((page + 1) * size, total)} trong {total} hợp đồng
            </span>
            <select
              aria-label="Số dòng mỗi trang"
              value={size}
              onChange={(e) => change({ size: Number(e.target.value) })}
            >
              {[15, 30, 50].map((n) => (
                <option key={n} value={n}>
                  {n} / trang
                </option>
              ))}
            </select>
            {pages > 1 && (
              <nav aria-label="Phân trang">
                <button
                  type="button"
                  className="contract-action-btn"
                  disabled={page === 0}
                  onClick={() => change({ page: page - 1 })}
                >
                  Trang trước
                </button>
                {Array.from({ length: Math.min(5, pages) }, (_, i) => startPage + i).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="contract-action-btn"
                    aria-current={n === page ? 'page' : undefined}
                    onClick={() => change({ page: n })}
                  >
                    {n + 1}
                  </button>
                ))}
                <button
                  type="button"
                  className="contract-action-btn"
                  disabled={page >= pages - 1}
                  onClick={() => change({ page: page + 1 })}
                >
                  Trang sau
                </button>
              </nav>
            )}
          </div>
        </>
      )}
    </section>
  );
}
