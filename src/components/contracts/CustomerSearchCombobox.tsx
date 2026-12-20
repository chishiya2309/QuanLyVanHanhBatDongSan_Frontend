import { useContractPicker } from './useContractPicker';
import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { fold, searchCustomers, searchTerm, phoneDigits, type SearchCustomer } from '../../utils/customerSearch';
import './customerSearch.css';

interface Props {
  id: string;
  customers: SearchCustomer[];
  selected?: SearchCustomer;
  query: string;
  disabled: boolean;
  invalid?: boolean;
  describedBy?: string;
  onQuery: (query: string) => void;
  onSelect: (id: string) => void;
  onAdd: () => void;
}

function highlight(text: string, term: string, phone = false) {
  const value = phone ? text.replaceAll(' ', '') : fold(text);
  const matches = new Set<number>();
  for (const word of term.split(' ').filter(Boolean)) {
    const start = value.indexOf(word);
    if (start >= 0) for (let i = start; i < start + word.length; i++) matches.add(i);
  }
  let index = 0;
  return text.split('').map((c, i) => phone && c === ' ' ? c :
    matches.has(index++) ? <mark key={i}>{c}</mark> : c);
}

function Profile({ customer, term = '' }: { customer: SearchCustomer; term?: string }) {
  const name = customer.fullName.normalize('NFC').trim().replace(/\s+/g, ' ');
  const phone = phoneDigits(customer.phone ?? '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
  return <>
    <span className="cs-avatar" aria-hidden>{name.split(' ').filter((_, i, a) => !i || i === a.length - 1).map(s => s[0]).join('').toUpperCase()}</span>
    <span className="cs-info">{highlight(name, term)}
      <small>{phone ? highlight(phone, term, true) : 'Chưa có SĐT'}
        {customer.identityNo && customer.identityNo.length >= 4 && ' · CCCD ••••' + customer.identityNo.slice(-4)}</small>
    </span>
  </>;
}

export function CustomerSearchCombobox({ id, customers, selected, query, disabled, invalid, describedBy, onQuery, onSelect, onAdd }: Props) {
  const results = useMemo(() => searchCustomers(customers, query), [customers, query]);
  const term = searchTerm(query);
  const { input, popup, list, active, resetPicker, visible, setOpen, limit, setLimit, onKeyDown } =
    useContractPicker(results, disabled || !!selected, choose);

  function reset(value: string) {
    onQuery(value);
    resetPicker();
  }

  function choose(value: string) {
    onSelect(value);
    reset('');
    setOpen(false);
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  if (selected) return <button id={id} type="button" className="cs-row cs-selected" disabled={disabled} onClick={() => choose('')}>
    <Profile customer={selected} /><strong>Thay đổi</strong>
  </button>;

  return <div className="cs-search">
    <svg className="cs-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
    </svg>
    <input id={id} ref={input} role="combobox" aria-expanded={visible} aria-autocomplete="list"
      aria-controls={visible ? list : undefined} aria-activedescendant={visible && results[active] ? list + active : undefined}
      aria-invalid={invalid || undefined} aria-describedby={describedBy}
      autoComplete="off" required disabled={disabled} placeholder="Tìm tên, số điện thoại hoặc 4 số cuối CCCD"
      value={query} onChange={e => reset(e.target.value)} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
      onKeyDown={onKeyDown} />
    {query && <button type="button" className="cs-clear" aria-label="Xóa từ khóa" onClick={() => { reset(''); input.current?.focus(); }}>Xóa</button>}
    {visible && createPortal(<div className="cs-popup" ref={popup} onMouseDown={e => e.preventDefault()}
      onClick={e => e.stopPropagation()} onScroll={e => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 60 && limit < results.length) setLimit(limit + 8);
      }}>
      <div className="cs-count" role="status">{!customers.length ? 'Chưa có khách thuê. Hãy thêm khách đầu tiên.' :
        results.length ? results.length + ' khách thuê phù hợp' : 'Không tìm thấy khách thuê phù hợp. Kiểm tra lại tên hoặc số điện thoại.'}</div>
      <div id={list} role="listbox" aria-label="Khách thuê">
        {results.slice(0, limit).map((customer, i) => <div role="option" id={list + i} key={customer.id}
          aria-selected={i === active} className="cs-row" onClick={() => choose(customer.id)}>
          <Profile customer={customer} term={term} />
        </div>)}
      </div>
      <button type="button" className="cs-add" onClick={onAdd}>Thêm khách mới{/^0\d{9}$/.test(term) && ' với SĐT ' + term}</button>
    </div>, document.body)}
  </div>;
}
