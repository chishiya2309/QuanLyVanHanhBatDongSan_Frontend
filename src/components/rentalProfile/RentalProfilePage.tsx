import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AuthApiError } from '../../services/authErrors';
import { getRentalProfile } from '../../services/rentalProfileApi';
import { rentalProfileMessages as messages, rentalProfileTitle, type RentalProfile, type RentalProfileData, type RentedRoom } from '../../types/rentalProfile';
import { profileBirthDate, profileIdentityType } from '../../utils/profilePresentation';
import { invoicePath } from '../../services/invoiceApi';
import { provisionalPath } from '../../utils/provisionalChargeNavigation';
import './rentalProfile.css';

const missing = 'Chưa cập nhật';
const emptyContractValue = '—';
const areaFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 20 });
const vndFormat = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const assetConditionLabels: Record<string, string> = {
  GOOD: 'Tốt',
  NEED_REPAIR: 'Cần sửa',
  BROKEN: 'Hỏng',
  RETIRED: 'Ngừng dùng',
};

function formatDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

function formatContractTerm(room: RentedRoom): string {
  const start = formatDate(room.startDate);
  const end = formatDate(room.endDate);
  if (start && end) return `${start} – ${end}`;
  if (start) return `Từ ${start}`;
  return emptyContractValue;
}

function formatRoomAssets(room: RentedRoom): ReactNode {
  if (!room.assets || room.assets.length === 0) return 'Chưa ghi nhận tài sản bàn giao';
  const labels = room.assets.map((asset) => {
    const cond = asset.condition ? assetConditionLabels[asset.condition] : '';
    return cond ? `${asset.name} (${cond})` : asset.name;
  });
  if (labels.length <= 3) {
    return labels.join(', ');
  }
  return (
    <details className="rp-assets-details">
      <summary>Xem danh sách {labels.length} tài sản bàn giao</summary>
      <ul className="rp-assets-list">
        {labels.map((label, idx) => (
          <li key={idx}>{label}</li>
        ))}
      </ul>
    </details>
  );
}

const roomFields: readonly [string, (room: RentedRoom) => ReactNode][] = [
  ['Mã phòng', (room: RentedRoom) => room.code],
  ['Tên phòng', (room: RentedRoom) => room.name],
  ['Diện tích', (room: RentedRoom) => room.area === null ? missing : `${areaFormat.format(room.area)} m²`],
  ['Tầng', (room: RentedRoom) => room.floor],
  ['Tòa nhà', (room: RentedRoom) => room.buildingName],
  ['Địa chỉ tòa nhà', (room: RentedRoom) => room.buildingAddress],
  ['Số hợp đồng', (room: RentedRoom) => room.contractNumber || emptyContractValue],
  ['Giá thuê', (room: RentedRoom) => room.rent == null ? emptyContractValue : `${vndFormat.format(room.rent)}/tháng`],
  ['Tiền cọc', (room: RentedRoom) => room.depositRequired == null ? emptyContractValue : vndFormat.format(room.depositRequired)],
  ['Thời hạn hợp đồng', (room: RentedRoom) => formatContractTerm(room)],
  ['Tài sản bàn giao', (room: RentedRoom) => formatRoomAssets(room)],
];

function renderFieldValue(val: ReactNode): ReactNode {
  if (typeof val === 'string') return val.trim() || missing;
  return val ?? missing;
}

function ProfileFields({ profile }: { profile: RentalProfile }) {
  const fields = [
    ['Họ tên', profile.fullName], ['Số điện thoại', profile.phone], ['Email', profile.email],
    ['Loại giấy tờ', profileIdentityType(profile.identityType)], ['Số giấy tờ', profile.identityNo],
    ['Ngày sinh', profileBirthDate(profile.birthDate)], ['Địa chỉ', profile.address],
  ];
  return <dl className="rp-fields">
    {fields.map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd>{value?.trim() || missing}</dd>
    </div>)}
  </dl>;
}

function Rooms({ rooms }: { rooms: RentedRoom[] }) {
  return <>
    <table className="rp-table" aria-labelledby="rp-rooms-title">
      <thead><tr>{roomFields.map(([label]) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{rooms.map((room, index) => (
        <tr key={index}>{roomFields.map(([label, value]) => <td key={label}>{renderFieldValue(value(room))}</td>)}</tr>
      ))}</tbody>
    </table>
    <ul className="rp-room-list" aria-labelledby="rp-rooms-title">
      {rooms.map((room, index) => <li key={index}><dl className="rp-fields">
        {roomFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{renderFieldValue(value(room))}</dd></div>)}
      </dl></li>)}
    </ul>
  </>;
}

type State =
  | { kind: 'loading' }
  | { kind: 'ready' | 'retryingRooms'; data: RentalProfileData }
  | { kind: 'forbidden' | 'notFound' | 'failure' };

function Skeleton() {
  return <div className="rp-skeleton" aria-hidden="true"><span /><span /><span /></div>;
}

function RentalProfileContent({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const pending = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    try {
      const data = await getRentalProfile(controller.signal);
      if (!controller.signal.aborted) setState({ kind: 'ready', data });
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) return;
      const status = error instanceof AuthApiError ? error.status : 0;
      if (status === 401) {
        setState({ kind: 'loading' });
        onSessionExpired();
      } else {
        setState({ kind: status === 403 ? 'forbidden' : status === 404 ? 'notFound' : 'failure' });
      }
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [onSessionExpired]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void load(); });
    return () => {
      active = false;
      pending.current?.abort();
      pending.current = null;
    };
  }, [load]);

  function retry() {
    if (pending.current) return;
    setState(state.kind === 'ready' ? { kind: 'retryingRooms', data: state.data } : { kind: 'loading' });
    void load();
  }

  if (state.kind === 'forbidden' || state.kind === 'notFound' || state.kind === 'failure') {
    return <div className="rp-notice">
      <p role="alert">{state.kind === 'forbidden' ? messages.forbidden : state.kind === 'notFound' ? messages.notFound : messages.profileFailure}</p>
      {state.kind === 'failure' && <button type="button" className="rp-retry" onClick={retry}>Thử lại</button>}
    </div>;
  }

  const data = 'data' in state ? state.data : null;
  const roomsBusy = state.kind === 'loading' || state.kind === 'retryingRooms';
  return <>
    {roomsBusy && <p className="rp-loading" role="status">{data ? 'Đang tải thông tin phòng…' : 'Đang tải hồ sơ và thông tin phòng…'}</p>}
    <section className="rp-section" aria-labelledby="rp-profile-title" aria-busy={!data}>
      <h2 id="rp-profile-title">Hồ sơ cá nhân</h2>
      {data ? <ProfileFields profile={data.profile} /> : <Skeleton />}
    </section>
    <section className="rp-section" aria-labelledby="rp-rooms-title" aria-busy={roomsBusy}>
      <h2 id="rp-rooms-title">Phòng đang thuê</h2>
      {!data && <Skeleton />}
      {data?.roomsStatus === 'LOADED' && <Rooms rooms={data.rooms} />}
      {data?.roomsStatus === 'EMPTY' && <p role="status" className="rp-empty">{messages.empty}</p>}
      {data?.roomsStatus === 'LOAD_FAILED' && <div className="rp-notice">
        {!roomsBusy && <p role="alert">{messages.roomFailure}</p>}
        <button type="button" className="rp-retry" disabled={roomsBusy} onClick={retry}>Thử lại</button>
      </div>}
      {data?.roomsStatus === 'INVALID_LINK' && <p role="alert" className="rp-notice">{messages.invalidLink}</p>}
    </section>
  </>;
}

export function RentalProfilePage({
  allowed,
  onSessionExpired,
  onNavigatePath,
}: {
  allowed: boolean;
  onSessionExpired: () => void;
  onNavigatePath?: (path: string) => void;
}) {
  return <div className="rp-page">
    <div className="rp-page-header">
      <h1>{rentalProfileTitle}</h1>
      {allowed && onNavigatePath && (
        <div className="rp-quick-links" role="navigation" aria-label="Lối tắt cho khách thuê">
          <button type="button" className="rp-quick-btn" onClick={() => onNavigatePath(provisionalPath('CUSTOMER'))}>
            Xem tạm tính điện nước
          </button>
          <button type="button" className="rp-quick-btn rp-quick-btn--primary" onClick={() => onNavigatePath(invoicePath('customer'))}>
            Hóa đơn &amp; thanh toán VietQR
          </button>
        </div>
      )}
    </div>
    {allowed ? <RentalProfileContent onSessionExpired={onSessionExpired} />
      : <p role="alert" className="rp-notice">{messages.forbidden}</p>}
  </div>;
}
