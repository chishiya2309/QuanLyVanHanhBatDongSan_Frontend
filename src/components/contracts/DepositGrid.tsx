import { useEffect, useState, useRef, useId } from 'react';
import type { DepositContract as Contract, DepositContractRoute as Route, DepositOverview, DepositStatus } from '../../types/depositContract';
import { buildDepositContractUrl } from '../../utils/depositContractNavigation';
import { formatDateDisplay } from '../../utils/customerValidation';
import './depositGrid.css';

const statuses: Record<DepositStatus, string> = {
  RESERVED: 'Đang giữ chỗ', DRAFT: 'Nháp', CONVERTED: 'Đã chuyển thuê', CANCELLED: 'Đã hủy',
};
const sorts = { createdAt: 'Ngày tạo', reservedFrom: 'Ngày cọc', amountRequired: 'Tiền cọc', moveInDate: 'Ngày nhận' };
const money = (n: number) => n.toLocaleString('vi-VN') + ' VNĐ';
type Action = (contract: Contract) => void;
interface Props {
  result?: DepositOverview;
  route: Route;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onNavigate: (url: string) => void;
  onDetail: Action;
  onEdit: Action;
  onExport: Action;
  onCancel: Action;
  onConvert: Action;
  onCash: (contract: Contract, mode: 'DEPOSIT_RECEIPT' | 'CANCELLED_DEPOSIT_REFUND') => void;
}

function Arrival({ contract, today }: { contract: Contract; today?: string }) {
  const days = today && contract.status === 'RESERVED'
    ? (Date.parse(contract.moveInDate) - Date.parse(today)) / 86400000 : NaN;
  const note = days < 0 ? 'Quá ' + -days + ' ngày' : days === 0 ? 'Hôm nay' :
    days === 1 ? 'Ngày mai' : days <= 7 ? 'Còn ' + days + ' ngày' : '';
  return <>{formatDateDisplay(contract.moveInDate)}
    {note && <small className={days < 0 ? 'dg-late' : days <= 1 ? 'dg-soon' : ''}>{note}</small>}
  </>;
}

function Actions({ c, props }: { c: Contract; props: Props }) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const editable = c.status === 'DRAFT' || c.status === 'RESERVED';
  const amounts = props.result?.balances?.[c.id];
  const held = amounts ? amounts.received - amounts.refunded : 0;
  return <>
    <button className="contract-action-btn" type="button" popoverTarget={id}
      aria-label={'Thao tác ' + c.contractNumber}
      onClick={e => {
        const rect = e.currentTarget.getBoundingClientRect();
        const el = menu.current!;
        const above = window.innerHeight - rect.bottom < 285 && rect.top > window.innerHeight - rect.bottom;
        Object.assign(el.style, {
          left: Math.max(8, rect.right - 208) + 'px',
          top: (above ? rect.top - 4 : rect.bottom + 4) + 'px',
          maxHeight: Math.max(80, (above ? rect.top : window.innerHeight - rect.bottom) - 12) + 'px',
          transform: above ? 'translateY(-100%)' : '',
        });
      }}>Thao tác</button>
    <div id={id} ref={menu} popover="auto" className="dg-menu" onClick={() => menu.current?.hidePopover?.()}>
      <strong>{c.roomCode} · {c.partySnapshot?.customerName || c.contractNumber}</strong>
      <button onClick={() => props.onDetail(c)}>Xem chi tiết</button>
      <button onClick={() => props.onExport(c)}>Xuất hợp đồng</button>
      {editable && held < c.amountRequired && <button onClick={() => props.onCash(c, 'DEPOSIT_RECEIPT')}>Thu tiền cọc</button>}
      {c.status === 'CANCELLED' && held > 0 && <button onClick={() => props.onCash(c, 'CANCELLED_DEPOSIT_REFUND')}>Hoàn tiền cọc</button>}
      {c.status === 'RESERVED' && <button onClick={() => props.onConvert(c)}>Chuyển sang hợp đồng thuê</button>}
      {editable && <button onClick={() => props.onEdit(c)}>Chỉnh sửa</button>}
      {editable && <button className="dg-late" onClick={() => props.onCancel(c)}>Hủy đặt cọc</button>}
    </div>
  </>;
}

function Search({ initial, submit }: { initial: string; submit: (value: string) => void }) {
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
  return <input type="search" aria-label="Tìm hợp đồng" placeholder="Tìm mã hợp đồng, phòng, tên khách, số điện thoại"
    value={text} onChange={e => setText(e.target.value)}
    onKeyDown={e => { if (e.key === 'Enter') submit(text.trim()); }} />;
}

export function DepositGrid(props: Props) {
  const { route, result, loading, failed, onNavigate } = props;
  const [advanced, setAdvanced] = useState(!!(route.payment || route.from || route.to));
  const [copyStatus, setCopyStatus] = useState('');
  useEffect(() => {
    if (!copyStatus) return;
    const timer = window.setTimeout(() => setCopyStatus(''), 3000);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);
  const [resetKey, setResetKey] = useState(0);
  const page = result?.page ?? route.page ?? 0;
  const size = route.size ?? 15;
  const pages = result?.totalPages ?? 0;
  const total = result?.totalElements ?? 0;
  const summary = result?.summary;
  const sort = route.sort || 'createdAt';
  const asc = route.direction === 'asc';
  const change = (patch: Partial<Route>) => onNavigate(buildDepositContractUrl({ ...route, page: 0, ...patch }));
  const reset = () => {
    setResetKey(k => k + 1);
    onNavigate(buildDepositContractUrl({ size: route.size }));
  };
  const sortBy = (field: string) => change({ sort: field, direction: field === sort && !asc ? 'asc' : 'desc' });
  const head = (field: keyof typeof sorts, label: string) => <th aria-sort={sort === field ? (asc ? 'ascending' : 'descending') : 'none'}>
    <button className="dg-text" onClick={() => sortBy(field)}>{label}</button>
  </th>;
  const cards = [
    ['reserved', 'Đang giữ chỗ', summary && money(summary.required) + ' yêu cầu'],
    ['upcoming', 'Sắp nhận phòng', 'Hôm nay và 6 ngày tới'],
    ['overdue', 'Quá ngày nhận', 'Cần liên hệ khách'],
    ['outstanding', 'Chưa thu đủ cọc', summary && 'Thiếu ' + money(summary.missing)],
  ] as const;
  const jump = (to: number) => change({ page: to });
  const start = Math.max(0, Math.min(page - 2, pages - 5));
  return <section className="dg" aria-label="Danh sách hợp đồng đặt cọc" aria-busy={loading}>
    {summary && <div className="dg-cards">{cards.map(([key, label, note]) => {
      const reserved = key === 'reserved';
      const active = reserved ? route.status === 'RESERVED' : route.focus === key;
      return <button key={key} aria-pressed={active} onClick={() => change({
        focus: reserved || active ? undefined : key, status: reserved && !active ? 'RESERVED' : undefined,
      })}>
        <span>{label}</span><strong className={key === 'overdue' && summary[key] ? 'dg-late' : ''}>{summary[key]}</strong>
        <small>{note}</small>
      </button>;
    })}</div>}
    <div className="dg-tools">
      <Search key={resetKey} initial={route.keyword || ''}
        submit={value => change({ keyword: value || undefined })} />
      <select aria-label="Tòa nhà" value={route.buildingId || ''} onChange={e => change({ buildingId: e.target.value })}>
        <option value="">Tất cả tòa nhà</option>
        {result?.buildings?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <button className="contract-action-btn" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>Bộ lọc{route.payment || route.from || route.to ? ' đang bật' : ''}</button>
      <button className="contract-action-btn" onClick={reset}>Đặt lại</button>
    </div>
    {advanced && <div className="dg-tools">
      <select aria-label="Tình trạng thu tiền" value={route.payment || ''} onChange={e => change({ payment: e.target.value })}>
        <option value="">Tất cả thanh toán</option><option value="unpaid">Chưa thu</option>
        <option value="partial">Thu một phần</option><option value="paid">Đã thu đủ</option><option value="refunded">Đã hoàn tiền</option>
      </select>
      <select aria-label="Lọc ngày" value={route.dateField || 'moveInDate'} onChange={e => change({ dateField: e.target.value })}>
        <option value="moveInDate">Ngày nhận dự kiến</option><option value="reservedFrom">Ngày đặt cọc</option>
      </select>
      <label>Từ <input type="date" value={route.from || ''} max={route.to} onChange={e => change({ from: e.target.value })} /></label>
      <label>Đến <input type="date" value={route.to || ''} min={route.from} onChange={e => change({ to: e.target.value })} /></label>
    </div>}
    {route.from && route.to && route.from > route.to && <span role="alert" className="dg-late">Ngày kết thúc phải từ ngày bắt đầu trở đi.</span>}
    <div className="dg-bar">
      <div className="dg-tabs">
        {['', ...Object.keys(statuses)].map(key => <button key={key} aria-pressed={!route.focus && (route.status || '') === key}
          onClick={() => change({ status: key as DepositStatus || undefined, focus: undefined })}>
          {statuses[key as DepositStatus] || 'Tất cả'} {summary?.[key.toLowerCase() || 'total']}
        </button>)}
      </div>
      <div className="dg-order">
        <select aria-label="Sắp xếp theo" value={sort} onChange={e => change({ sort: e.target.value })}>
          {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <button className="contract-action-btn" onClick={() => sortBy(sort)}>{asc ? 'Tăng dần' : 'Giảm dần'}</button>
      </div>
    </div>
    {copyStatus && <small role="status">{copyStatus}</small>}
    {failed ? <button className="contract-action-btn" onClick={props.onRetry}>Thử lại</button> :
      !result?.content.length ? <div className="dg-empty">{loading ? 'Đang tải hợp đồng…' : <>
        <p>Không tìm thấy hợp đồng phù hợp.</p><button className="contract-action-btn" onClick={reset}>Xóa bộ lọc</button>
      </>}</div> : <>
      <table>
        <thead><tr>{head('createdAt','Hợp đồng')}<th>Phòng</th><th>Khách thuê</th>
          {head('amountRequired','Tiền cọc')}{head('moveInDate','Ngày nhận')}<th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>{result.content.map(c => {
          const a = result.balances?.[c.id];
          const phone = c.customerPhone || c.partySnapshot?.phone;
          const due = a && c.amountRequired - a.received + a.refunded;
          return <tr key={c.id}>
            <td><button className="dg-text dg-id" onClick={() => props.onDetail(c)}>{c.contractNumber}</button>
              <small>Cọc {formatDateDisplay(c.reservedFrom)}</small></td>
            <td><strong title={c.roomName}>{c.roomCode}</strong><small>{c.buildingName} · Tầng {c.floorLevel}</small></td>
            <td>{c.partySnapshot?.customerName || 'Thiếu thông tin khi lập'}
              {phone && <small><button className="dg-text" title="Sao chép số liên hệ" aria-label={'Sao chép ' + phone}
                onClick={async () => {
                  try { await navigator.clipboard.writeText(phone); setCopyStatus('Đã sao chép ' + phone); }
                  catch { setCopyStatus('Không sao chép được. Số điện thoại: ' + phone); }
                }}>{phone}</button>{c.customerPhone && phone !== c.partySnapshot?.phone && ' (hiện tại)'}</small>}</td>
            <td><strong>{money(c.amountRequired)}</strong>
              {a && <small>{a.refunded > 0 ? 'Đã hoàn ' + money(a.refunded) :
                !a.received ? 'Chưa thu' : !due || due < 0 ? 'Đã thu đủ' : 'Đã thu ' + money(a.received)}</small>}
              {due && due > 0 && a.received > 0 && c.status === 'RESERVED' ? <small>Thiếu {money(due)}</small> : null}
            </td>
            <td><Arrival contract={c} today={result.today} /></td>
            <td><span className={'dg-badge dg-' + c.status}>{statuses[c.status]}</span></td>
            <td><Actions c={c} props={props} /></td>
          </tr>;
        })}</tbody>
      </table>
      <div className="dg-bar">
        <span>Hiển thị {page * size + 1}–{Math.min(total,(page + 1) * size)} trong {total} hợp đồng</span>
        <select aria-label="Số dòng mỗi trang" value={size} onChange={e => change({ size: Number(e.target.value) })}>
          {[15,30,50].map(n => <option key={n} value={n}>{n} dòng</option>)}
        </select>
        <nav aria-label="Trang hợp đồng">
          <button disabled={!page} onClick={() => jump(0)}>Đầu</button>
          <button disabled={!page} onClick={() => jump(page - 1)}>Trước</button>
          {Array.from({ length: Math.min(5,pages) }, (_,i) => start+i).map(n =>
            <button key={n} aria-current={n === page ? 'page' : undefined} onClick={() => jump(n)}>{n+1}</button>)}
          <button disabled={page + 1 >= pages} onClick={() => jump(page+1)}>Tiếp</button>
          <button disabled={page + 1 >= pages} onClick={() => jump(pages-1)}>Cuối</button>
        </nav>
      </div>
    </>}
  </section>;
}
