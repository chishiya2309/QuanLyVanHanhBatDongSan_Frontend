import React, { useState } from 'react';
import {
  type PlatformSettingItem,
  resetPlatformSetting,
  updatePlatformSetting,
} from '../../services/platformSettingsApi';

interface EditPlatformSettingModalProps {
  setting: PlatformSettingItem;
  onClose: () => void;
  onSaved: (updated: PlatformSettingItem, message: string) => void;
}

export const EditPlatformSettingModal: React.FC<EditPlatformSettingModalProps> = ({
  setting,
  onClose,
  onSaved,
}) => {
  const [value, setValue] = useState(setting.value);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateValue = (raw: string): string | null => {
    if (setting.type === 'BOOLEAN') {
      const lower = raw.trim().toLowerCase();
      if (lower !== 'true' && lower !== 'false') {
        return 'Giá trị kiểu BOOLEAN chỉ chấp nhận true hoặc false.';
      }
      return null;
    }
    if (setting.type === 'INTEGER') {
      const trimmed = raw.trim();
      if (!/^-?\d+$/.test(trimmed)) {
        return 'Giá trị kiểu INTEGER phải là số nguyên hợp lệ.';
      }
      const num = Number(trimmed);
      if (setting.key === 'platform.upload.max_file_size_mb' && (num < 1 || num > 100)) {
        return 'Giới hạn dung lượng tải lên phải từ 1 đến 100 MB.';
      }
      if (setting.key === 'platform.session.timeout_minutes' && (num < 5 || num > 10080)) {
        return 'Thời hạn phiên đăng nhập phải từ 5 đến 10080 phút.';
      }
      if (setting.key === 'platform.subscription.grace_period_days' && (num < 0 || num > 60)) {
        return 'Thời gian ân hạn phải từ 0 đến 60 ngày.';
      }
      return null;
    }
    if (setting.type === 'JSON') {
      try {
        const parsed = JSON.parse(raw.trim());
        if (parsed === null || typeof parsed !== 'object') {
          return 'Giá trị kiểu JSON phải là một JSON Object ({...}) hoặc Array ([...]).';
        }
        return null;
      } catch {
        return 'Chuỗi JSON không hợp lệ. Vui lòng kiểm tra lại cú pháp.';
      }
    }
    if (raw.length > 2000) {
      return 'Giá trị chuỗi không được vượt quá 2000 ký tự.';
    }
    return null;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationErr = validateValue(value);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await updatePlatformSetting(setting.key, value);
      onSaved(res.data, res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật tham số cấu hình.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetNow = async () => {
    setError(null);
    setResetting(true);
    try {
      const res = await resetPlatformSetting(setting.key);
      onSaved(res.data, res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể khôi phục giá trị gốc.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="ps-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ps-edit-title">
      <div className="ps-modal">
        <div className="ps-modal-head">
          <div>
            <h3 id="ps-edit-title" className="ps-modal-title">Chỉnh sửa tham số nền tảng</h3>
            <code className="ps-key-code">{setting.key}</code>
          </div>
          <span className={`ps-badge ps-badge-${setting.type.toLowerCase()}`}>{setting.type}</span>
        </div>

        {setting.description && (
          <p className="ps-modal-desc">{setting.description}</p>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="ps-field">
            <label htmlFor="ps-value-input" className="ps-label">Giá trị cấu hình</label>

            {setting.type === 'BOOLEAN' ? (
              <div className="ps-bool-toggle">
                <label className="ps-switch">
                  <input
                    id="ps-value-input"
                    type="checkbox"
                    checked={value.trim().toLowerCase() === 'true'}
                    onChange={(e) => {
                      setValue(e.target.checked ? 'true' : 'false');
                      setError(null);
                    }}
                  />
                  <span className="ps-switch-slider" />
                </label>
                <span className="ps-bool-label">
                  {value.trim().toLowerCase() === 'true' ? 'Đang bật (true)' : 'Đang tắt (false)'}
                </span>
              </div>
            ) : setting.type === 'INTEGER' ? (
              <input
                id="ps-value-input"
                type="number"
                step={1}
                className={`ps-input${error ? ' is-error' : ''}`}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
              />
            ) : setting.type === 'JSON' ? (
              <textarea
                id="ps-value-input"
                rows={6}
                className={`ps-input ps-textarea-mono${error ? ' is-error' : ''}`}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
              />
            ) : (
              <input
                id="ps-value-input"
                type="text"
                maxLength={2000}
                className={`ps-input${error ? ' is-error' : ''}`}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
              />
            )}

            <div className="ps-default-hint">
              Giá trị gốc mặc định: <code>{setting.defaultValue}</code>
            </div>

            {error && (
              <p className="ps-field-error" role="alert">{error}</p>
            )}
          </div>

          <div className="ps-modal-footer">
            <div className="ps-modal-left-actions">
              <button
                type="button"
                className="ps-btn ps-btn-secondary"
                disabled={saving || resetting}
                onClick={() => {
                  setValue(setting.defaultValue);
                  setError(null);
                }}
              >
                Điền giá trị gốc
              </button>
              <button
                type="button"
                className="ps-btn ps-btn-ghost"
                disabled={saving || resetting}
                onClick={handleResetNow}
              >
                {resetting ? 'Đang khôi phục...' : 'Khôi phục ngay'}
              </button>
            </div>
            <div className="ps-modal-right-actions">
              <button
                type="button"
                className="ps-btn ps-btn-secondary"
                disabled={saving || resetting}
                onClick={onClose}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="ps-btn ps-btn-primary"
                disabled={saving || resetting}
              >
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
