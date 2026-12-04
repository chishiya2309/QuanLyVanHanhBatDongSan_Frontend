import React, { useEffect, useState } from 'react';
import { listCustomers } from '../../services/customerApi';
import { getBuildings, getRoomsByBuilding } from '../../services/propertiesApi';
import {
  previewManualNotification,
  sendManualNotification,
  type ManualNotificationPreviewResponse,
  type ManualNotificationSendResponse,
  type RecipientTargetType,
} from '../../services/manualNotificationApi';
import type { CustomerResponse } from '../../types/customer';
import type { Building, Room } from '../../types/properties';
import './manualNotification.css';

interface CreateManualNotificationModalProps {
  open: boolean;
  onClose: () => void;
  onSent?: (result: ManualNotificationSendResponse) => void;
}

const TARGET_LABELS: Record<RecipientTargetType, string> = {
  ALL_CUSTOMERS: 'Toàn bộ khách thuê đang hoạt động',
  BUILDING: 'Theo tòa nhà',
  ROOM: 'Theo phòng',
  CUSTOMER: 'Khách thuê cụ thể',
};

export const CreateManualNotificationModal: React.FC<CreateManualNotificationModalProps> = ({
  open,
  onClose,
  onSent,
}) => {
  const [targetType, setTargetType] = useState<RecipientTargetType>('ALL_CUSTOMERS');
  const [selectedBuildingId, setSelectedBuildingId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [customers, setCustomers] = useState<CustomerResponse[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(false);

  const [preview, setPreview] = useState<ManualNotificationPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setError('');
      setSuccessMessage('');
      setPreview(null);
      setLoadingTargets(true);
    });

    Promise.all([
      getBuildings().catch(() => [] as Building[]),
      listCustomers({ page: 0, size: 100 }).then(p => p.content).catch(() => [] as CustomerResponse[]),
    ])
      .then(([buildingList, customerList]) => {
        if (!cancelled) {
          setBuildings(buildingList);
          setCustomers(customerList);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTargets(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    let cancelled = false;
    if (!open || targetType !== 'ROOM' || !selectedBuildingId) {
      void Promise.resolve().then(() => {
        if (!cancelled) setRooms([]);
      });
      return () => {
        cancelled = true;
      };
    }
    getRoomsByBuilding(selectedBuildingId)
      .then(list => {
        if (!cancelled) setRooms(list);
      })
      .catch(() => {
        if (!cancelled) setRooms([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, targetType, selectedBuildingId]);

  if (!open) return null;

  const needsTargetId = targetType !== 'ALL_CUSTOMERS';
  const targetReady = !needsTargetId || Boolean(targetId);
  const titleValid = title.trim().length > 0 && title.length <= 255;
  const bodyValid = body.trim().length > 0 && body.length <= 5000;
  const previewBlockedZero = preview !== null && preview.uniqueRecipientCount === 0;
  const canSend = targetReady && titleValid && bodyValid && !previewBlockedZero && !sending;

  function handleTargetTypeChange(nextType: RecipientTargetType) {
    setTargetType(nextType);
    setTargetId('');
    setSelectedBuildingId('');
    setPreview(null);
    setError('');
    setSuccessMessage('');
  }

  async function handlePreview() {
    if (!targetReady || previewLoading) return;
    setPreviewLoading(true);
    setError('');
    setSuccessMessage('');
    try {
      const result = await previewManualNotification(targetType, needsTargetId ? targetId : null);
      setPreview(result);
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : 'Chưa thể kiểm tra danh sách người nhận.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    setSending(true);
    setError('');
    setSuccessMessage('');
    try {
      const result = await sendManualNotification({
        targetType,
        targetId: needsTargetId ? targetId : null,
        title: title.trim(),
        body: body.trim(),
      });
      setSuccessMessage(`Gửi thông báo thành công tới ${result.recipientCount} khách thuê.`);
      onSent?.(result);
      setTitle('');
      setBody('');
      setPreview(null);
      window.setTimeout(() => {
        onClose();
      }, 600);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa thể gửi thông báo.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="uc66-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget && !sending) onClose();
      }}
    >
      <section className="uc66-modal" role="dialog" aria-modal="true" aria-label="Tạo thông báo thủ công">
        <header className="uc66-header">
          <div>
            <h2>Tạo thông báo thủ công</h2>
            <p className="uc66-subtitle">
              Gửi thông báo In-App và Email (nếu bật) tới khách thuê đang có hợp đồng hiệu lực.
            </p>
          </div>
          <button type="button" className="uc66-btn" onClick={onClose} disabled={sending}>
            Đóng
          </button>
        </header>

        <form className="uc66-form" onSubmit={e => void handleSubmit(e)}>
          <div className="uc66-field">
            <label className="uc66-label-row" htmlFor="uc66-target-type">
              <span>Phạm vi người nhận</span>
            </label>
            <select
              id="uc66-target-type"
              className="uc66-select"
              value={targetType}
              onChange={e => handleTargetTypeChange(e.target.value as RecipientTargetType)}
              disabled={sending}
            >
              {(Object.keys(TARGET_LABELS) as RecipientTargetType[]).map(key => (
                <option key={key} value={key}>
                  {TARGET_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {targetType === 'BUILDING' && (
            <div className="uc66-field">
              <label className="uc66-label-row" htmlFor="uc66-building">
                <span>Chọn tòa nhà</span>
              </label>
              <select
                id="uc66-building"
                className="uc66-select"
                value={targetId}
                onChange={e => {
                  setTargetId(e.target.value);
                  setPreview(null);
                }}
                disabled={loadingTargets || sending}
              >
                <option value="">-- Chọn tòa nhà --</option>
                {buildings.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {targetType === 'ROOM' && (
            <>
              <div className="uc66-field">
                <label className="uc66-label-row" htmlFor="uc66-room-building">
                  <span>Chọn tòa nhà chứa phòng</span>
                </label>
                <select
                  id="uc66-room-building"
                  className="uc66-select"
                  value={selectedBuildingId}
                  onChange={e => {
                    setSelectedBuildingId(e.target.value);
                    setTargetId('');
                    setPreview(null);
                  }}
                  disabled={loadingTargets || sending}
                >
                  <option value="">-- Chọn tòa nhà --</option>
                  {buildings.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="uc66-field">
                <label className="uc66-label-row" htmlFor="uc66-room">
                  <span>Chọn phòng</span>
                </label>
                <select
                  id="uc66-room"
                  className="uc66-select"
                  value={targetId}
                  onChange={e => {
                    setTargetId(e.target.value);
                    setPreview(null);
                  }}
                  disabled={!selectedBuildingId || sending}
                >
                  <option value="">-- Chọn phòng --</option>
                  {rooms.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.code} {r.name ? `- ${r.name}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {targetType === 'CUSTOMER' && (
            <div className="uc66-field">
              <label className="uc66-label-row" htmlFor="uc66-customer">
                <span>Chọn khách thuê</span>
              </label>
              <select
                id="uc66-customer"
                className="uc66-select"
                value={targetId}
                onChange={e => {
                  setTargetId(e.target.value);
                  setPreview(null);
                }}
                disabled={loadingTargets || sending}
              >
                <option value="">-- Chọn khách thuê --</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="uc66-field">
            <label className="uc66-label-row" htmlFor="uc66-title">
              <span>Tiêu đề thông báo</span>
              <span className={`uc66-counter${title.length > 255 ? ' uc66-counter--over' : ''}`}>
                {title.length}/255
              </span>
            </label>
            <input
              id="uc66-title"
              type="text"
              className="uc66-input"
              maxLength={255}
              placeholder="Ví dụ: Thông báo bảo trì hệ thống điện nước"
              value={title}
              onChange={e => setTitle(e.target.value)}
              disabled={sending}
            />
          </div>

          <div className="uc66-field">
            <label className="uc66-label-row" htmlFor="uc66-body">
              <span>Nội dung thông báo</span>
              <span className={`uc66-counter${body.length > 5000 ? ' uc66-counter--over' : ''}`}>
                {body.length}/5000
              </span>
            </label>
            <textarea
              id="uc66-body"
              className="uc66-textarea"
              maxLength={5000}
              placeholder="Nhập nội dung chi tiết gửi tới khách thuê..."
              value={body}
              onChange={e => setBody(e.target.value)}
              disabled={sending}
            />
          </div>

          {preview && (
            <div
              className={`uc66-preview-box${preview.uniqueRecipientCount === 0 ? ' uc66-preview-box--warn' : ''}`}
              role="status"
            >
              {preview.uniqueRecipientCount === 0 ? (
                <strong>Không tìm thấy khách thuê nào đang hoạt động có kênh liên lạc trong phạm vi đã chọn.</strong>
              ) : (
                <>
                  <strong>Sẽ gửi đến {preview.uniqueRecipientCount} khách thuê duy nhất.</strong>
                  {preview.skippedNoContactCount > 0 && (
                    <span>
                      (Bỏ qua {preview.skippedNoContactCount} khách thuê chưa có tài khoản ứng dụng và chưa có Email hợp lệ.)
                    </span>
                  )}
                  <ul className="uc66-recipient-list">
                    {preview.recipients.map(r => (
                      <li key={r.customerId} className="uc66-recipient-item">
                        <span>
                          {r.fullName || r.customerId}
                          {r.email ? ` — ${r.email}` : ''}
                        </span>
                        <span className="uc66-badges">
                          {r.hasInApp && <span className="uc66-badge">In-App</span>}
                          {r.hasEmail && <span className="uc66-badge uc66-badge--email">Email</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {error && (
            <div className="uc66-alert uc66-alert--error" role="alert">
              {error}
            </div>
          )}
          {successMessage && (
            <div className="uc66-alert uc66-alert--success" role="status">
              {successMessage}
            </div>
          )}

          <div className="uc66-actions">
            <button
              type="button"
              className="uc66-btn"
              disabled={!targetReady || previewLoading || sending}
              onClick={() => void handlePreview()}
            >
              {previewLoading ? 'Đang kiểm tra…' : 'Xem trước và kiểm tra người nhận'}
            </button>
            <button type="submit" className="uc66-btn uc66-btn--primary" disabled={!canSend}>
              {sending ? 'Đang gửi…' : 'Xác nhận gửi thông báo'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
