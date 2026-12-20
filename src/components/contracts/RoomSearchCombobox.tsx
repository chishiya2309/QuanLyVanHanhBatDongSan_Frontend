import { Fragment, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AvailableRoomForDeposit as Room } from '../../types/depositContract';
import { fold } from '../../utils/customerSearch';
import { matchesRoom, roomTerms, sortRooms } from '../../utils/roomSearch';
import { useContractPicker } from './useContractPicker';
import './roomSearch.css';

interface Props {
  rooms: Room[];
  selected?: Room;
  disabled: boolean;
  invalid?: boolean;
  describedBy?: string;
  priceDisplay?: 'deposit' | 'rent';
  onSelect: (room?: Room) => void;
  onReload: () => void;
}

const money = (n: number) => n > 0 ? n.toLocaleString('vi-VN') + ' đ' : 'Chưa thiết lập';

function highlight(text: string, terms: string[]) {
  const value = text.normalize('NFC');
  const normalized = fold(value);
  const ranges = terms.flatMap(term => {
    const start = normalized.indexOf(term);
    return start < 0 ? [] : [start, start + term.length];
  });
  if (!ranges.length) return value;
  const points = [...new Set([0, ...ranges, value.length])].sort((a, b) => a - b);
  return points.slice(1).map((end, i) => {
    const part = value.slice(points[i], end);
    return ranges.some((start, j) => j % 2 === 0 && start <= points[i] && end <= ranges[j + 1])
      ? <mark key={i}>{part}</mark> : part;
  });
}

export function RoomSearchCombobox({ rooms, selected, disabled, invalid, describedBy, priceDisplay = 'deposit', onSelect, onReload }: Props) {
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [query, setQuery] = useState('');
  const sorted = useMemo(() => sortRooms(rooms), [rooms]);
  const buildings = useMemo(() => new Map(sorted.map(r => [r.buildingId, r.buildingName])), [sorted]);
  const floors = useMemo(() => [...new Set(sorted.filter(r => !building || building === r.buildingId)
    .map(r => r.floorLevel))].sort((a, b) => a - b), [sorted, building]);
  const terms = roomTerms(query);
  const results = sorted.filter(r => matchesRoom(r, terms, building, floor));
  const { input, popup, list, active, resetPicker, visible, setOpen, limit, setLimit, onKeyDown } =
    useContractPicker(results, disabled || !!selected, choose);

  function reset(value = '') {
    setQuery(value);
    resetPicker();
  }

  function choose(id: string) {
    onSelect(rooms.find(r => r.id === id));
    setBuilding('');
    setFloor('');
    reset();
    setOpen(false);
    requestAnimationFrame(() => document.getElementById('room-select')?.focus());
  }

  if (selected) return <button type="button" id="room-select" className="rs-card" disabled={disabled} onClick={() => choose('')}>
    <span className="rs-line"><strong>{selected.code} · {selected.name}</strong><b>Thay đổi</b></span>
    <span>{selected.buildingName} · Tầng {selected.floorLevel}</span>
    <span className="rs-stats">
      <span>Diện tích<strong>{selected.area > 0 ? selected.area + ' m²' : '—'}</strong></span>
      <span>Giá thuê/tháng<strong>{money(selected.defaultRent)}</strong></span>
      <span>Cọc gợi ý<strong>{money(selected.defaultDeposit)}</strong></span>
    </span>
  </button>;

  if (!rooms.length && !disabled) return <div role="status">Không còn phòng trống.{' '}
    <button type="button" id="room-select" className="contract-action-btn" onClick={onReload}>Tải lại</button>
  </div>;

  return <>
    <div className="rs-filters">
      {buildings.size > 1 && <select aria-label="Lọc theo tòa nhà" disabled={disabled} value={building}
        onChange={e => { setBuilding(e.target.value); setFloor(''); reset(query); input.current?.focus(); }}>
        <option value="">Tất cả tòa nhà</option>
        {[...buildings].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>}
      {floors.length > 1 && <select aria-label="Lọc theo tầng" disabled={disabled} value={floor}
        onChange={e => { setFloor(e.target.value); reset(query); input.current?.focus(); }}>
        <option value="">Tất cả tầng</option>
        {floors.map(n => <option key={n} value={n}>Tầng {n}</option>)}
      </select>}
    </div>
    <div className="cs-search">
      <svg className="cs-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
      </svg>
      <input id="room-select" role="combobox" ref={input} required autoComplete="off" aria-autocomplete="list"
        placeholder="Tìm mã phòng, tên phòng, tòa nhà…" value={query} disabled={disabled}
        aria-expanded={visible} aria-controls={visible ? list : undefined}
        aria-invalid={invalid || undefined} aria-describedby={describedBy}
        aria-activedescendant={visible && results[active] ? list + active : undefined}
        onChange={e => reset(e.target.value)} onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} />
      {(query || building || floor) && <button type="button" className="cs-clear" aria-label="Xóa tìm kiếm và bộ lọc phòng"
        onClick={() => { setBuilding(''); setFloor(''); reset(); input.current?.focus(); }}>Xóa</button>}
    </div>
    {visible && createPortal(<div className="cs-popup rs-popup" ref={popup}
      onMouseDown={e => e.preventDefault()} onClick={e => e.stopPropagation()}
      onScroll={e => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 80 && limit < results.length) setLimit(limit + 8);
      }}>
      <div role="status" className="cs-count">{results.length ? results.length + ' phòng trống' :
        'Không tìm thấy phòng. Bấm Xóa để xóa từ khóa và bộ lọc.'}</div>
      <div role="listbox" id={list} aria-label="Phòng trống">
        {results.slice(0, limit).map((r, i) => {
          const displayedPrice = priceDisplay === 'rent' ? r.defaultRent : r.defaultDeposit;
          const priceLabel = priceDisplay === 'rent' ? 'Giá thuê/tháng' : 'Cọc gợi ý';
          return <Fragment key={r.id}>
            {results[i - 1]?.buildingId !== r.buildingId && <div role="presentation" className="rs-heading">{highlight(r.buildingName, terms)}</div>}
            <div role="option" aria-label={[r.code, r.name, r.buildingName, 'Tầng ' + r.floorLevel, money(displayedPrice)].join(', ')}
              id={list + i} aria-selected={i === active} className="cs-row rs-line" onClick={() => choose(r.id)}>
              <span><strong>{highlight(r.code, terms)}</strong> · {highlight(r.name, terms)}
                <small>{highlight('Tầng ' + r.floorLevel, terms)}{r.area > 0 && ' · ' + r.area + ' m²'}</small>
              </span>
              <span><strong>{money(displayedPrice)}</strong><small>{priceLabel}</small></span>
            </div>
          </Fragment>;
        })}
      </div>
    </div>, document.body)}
  </>;
}
