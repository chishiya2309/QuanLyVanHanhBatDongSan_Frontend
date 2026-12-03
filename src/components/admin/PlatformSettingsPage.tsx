import React, { useCallback, useEffect, useState } from 'react';
import {
  fetchPlatformSettings,
  type PlatformSettingItem,
  type SettingType,
} from '../../services/platformSettingsApi';
import { EditPlatformSettingModal } from './EditPlatformSettingModal';
import './platformSettings.css';

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export const PlatformSettingsPage: React.FC = () => {
  const [items, setItems] = useState<PlatformSettingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [typeFilter, setTypeFilter] = useState<SettingType | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [editing, setEditing] = useState<PlatformSettingItem | null>(null);

  const load = useCallback((signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    fetchPlatformSettings({ keyword, type: typeFilter }, signal)
      .then((data) => {
        if (!signal?.aborted) setItems(data);
      })
      .catch((err) => {
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : 'Không thể tải danh sách cấu hình nền tảng.');
        }
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, [keyword, typeFilter]);

  useEffect(() => {
    const ac = new AbortController();
    const timer = window.setTimeout(() => load(ac.signal), 180);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSaved = (updated: PlatformSettingItem, message: string) => {
    setItems((prev) => prev.map((row) => (row.key === updated.key ? updated : row)));
    setEditing(null);
    setToast(message);
  };

  return (
    <section className="ps-page" aria-label="Quản lý cấu hình nền tảng">
      <header className="ps-header">
        <div>
          <h1 className="ps-title">Cấu hình nền tảng</h1>
          <p className="ps-subtitle">
            Quản trị các tham số vận hành toàn cục của hệ thống RentOps. Mọi thay đổi có hiệu lực ngay lập tức (hot-reload) và được lưu vết kiểm toán.
          </p>
        </div>
      </header>

      {toast && (
        <div className="ps-alert ps-alert-success" role="status">{toast}</div>
      )}

      {error && (
        <div className="ps-alert ps-alert-error" role="alert">{error}</div>
      )}

      <div className="ps-toolbar">
        <input
          type="search"
          className="ps-input ps-search"
          placeholder="Tìm theo mã khóa (vd: upload, session) hoặc mô tả..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          aria-label="Tìm kiếm tham số cấu hình"
        />
        <select
          className="ps-input ps-select"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as SettingType | '')}
          aria-label="Lọc theo kiểu dữ liệu"
        >
          <option value="">Tất cả kiểu dữ liệu</option>
          <option value="STRING">STRING</option>
          <option value="INTEGER">INTEGER</option>
          <option value="BOOLEAN">BOOLEAN</option>
          <option value="JSON">JSON</option>
        </select>
      </div>

      <div className="ps-table-card">
        {loading ? (
          <p className="ps-empty">Đang tải danh sách tham số cấu hình...</p>
        ) : items.length === 0 ? (
          <p className="ps-empty">Không tìm thấy tham số cấu hình phù hợp.</p>
        ) : (
          <div className="ps-table-wrap">
            <table className="ps-table">
              <thead>
                <tr>
                  <th>Mã khóa</th>
                  <th>Giá trị hiện hành</th>
                  <th>Kiểu</th>
                  <th>Mô tả</th>
                  <th>Cập nhật gần nhất</th>
                  <th style={{ textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.key}>
                    <td>
                      <code className="ps-key-code">{item.key}</code>
                    </td>
                    <td>
                      <code className="ps-val-code">{item.value}</code>
                    </td>
                    <td>
                      <span className={`ps-badge ps-badge-${item.type.toLowerCase()}`}>
                        {item.type}
                      </span>
                    </td>
                    <td className="ps-desc-cell">{item.description || '—'}</td>
                    <td className="ps-audit-cell">
                      <div>{item.updatedByLoginName || 'Hệ thống'}</div>
                      <small>{formatDateTime(item.updatedAt)}</small>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="ps-btn ps-btn-secondary ps-btn-sm"
                        onClick={() => setEditing(item)}
                      >
                        Chỉnh sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <EditPlatformSettingModal
          setting={editing}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </section>
  );
};

export const PlatformSettingsForbidden: React.FC<{ onOverview?: () => void }> = ({ onOverview }) => (
  <section className="ps-page">
    <div className="ps-alert ps-alert-error" role="alert">
      Bạn không có quyền truy cập vào chức năng cấu hình nền tảng (chỉ dành cho Quản trị viên).
    </div>
    {onOverview && (
      <button type="button" className="ps-btn ps-btn-secondary" onClick={onOverview}>
        Quay về Tổng quan
      </button>
    )}
  </section>
);
