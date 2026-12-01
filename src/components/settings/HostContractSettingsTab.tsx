import React, { useEffect, useState } from 'react';
import {
  CONTRACT_SETTINGS_ERRORS,
  fetchContractReminderSettings,
  resetContractReminderSettings,
  updateContractReminderSettings,
} from '../../services/hostContractSettingsApi';

const MAX_MILESTONES = 5;

export const HostContractSettingsTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [thresholdInput, setThresholdInput] = useState('30');
  const [milestones, setMilestones] = useState<number[]>([30, 15, 7]);
  const [newDayInput, setNewDayInput] = useState('');

  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [milestoneError, setMilestoneError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setBannerError(null);
    fetchContractReminderSettings(ac.signal)
      .then((data) => {
        if (ac.signal.aborted) return;
        setEnabled(data.contractReminderEnabled);
        setThresholdInput(String(data.expiryThresholdDays));
        setMilestones([...data.contractReminderDays].sort((a, b) => b - a));
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        setBannerError(err instanceof Error ? err.message : 'Không thể tải cấu hình theo dõi và nhắc hợp đồng.');
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const parsedThreshold = (): number | null => {
    const trimmed = thresholdInput.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const val = Number(trimmed);
    if (!Number.isInteger(val) || val < 1 || val > 365) return null;
    return val;
  };

  const handleAddMilestone = () => {
    setMilestoneError(null);
    const trimmed = newDayInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setMilestoneError(CONTRACT_SETTINGS_ERRORS.CONTRACT_REMINDER_DAYS_INVALID);
      return;
    }
    const val = Number(trimmed);
    if (!Number.isInteger(val) || val <= 0) {
      setMilestoneError(CONTRACT_SETTINGS_ERRORS.CONTRACT_REMINDER_DAYS_INVALID);
      return;
    }
    if (milestones.includes(val)) {
      setMilestoneError('Mốc ngày này đã tồn tại trong danh sách.');
      return;
    }
    if (milestones.length >= MAX_MILESTONES) {
      setMilestoneError(CONTRACT_SETTINGS_ERRORS.CONTRACT_REMINDER_DAYS_LIMIT_EXCEEDED);
      return;
    }
    const threshold = parsedThreshold();
    if (threshold !== null && val > threshold) {
      setMilestoneError(CONTRACT_SETTINGS_ERRORS.CONTRACT_REMINDER_EXCEEDS_THRESHOLD);
      return;
    }
    setMilestones((prev) => [...prev, val].sort((a, b) => b - a));
    setNewDayInput('');
  };

  const handleRemoveMilestone = (day: number) => {
    setMilestoneError(null);
    setMilestones((prev) => prev.filter((item) => item !== day));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBannerError(null);
    setThresholdError(null);
    setMilestoneError(null);

    const threshold = parsedThreshold();
    if (threshold === null) {
      setThresholdError(CONTRACT_SETTINGS_ERRORS.CONTRACT_THRESHOLD_INVALID);
      return;
    }

    if (enabled) {
      if (milestones.length === 0) {
        setMilestoneError('Vui lòng thêm ít nhất 1 mốc ngày nhắc nhở.');
        return;
      }
      if (milestones.length > MAX_MILESTONES) {
        setMilestoneError(CONTRACT_SETTINGS_ERRORS.CONTRACT_REMINDER_DAYS_LIMIT_EXCEEDED);
        return;
      }
      const maxDay = Math.max(...milestones);
      if (maxDay > threshold) {
        setMilestoneError(CONTRACT_SETTINGS_ERRORS.CONTRACT_REMINDER_EXCEEDS_THRESHOLD);
        return;
      }
    }

    setSaving(true);
    try {
      const result = await updateContractReminderSettings({
        expiryThresholdDays: threshold,
        contractReminderEnabled: enabled,
        contractReminderDays: milestones,
      });
      setEnabled(result.data.contractReminderEnabled);
      setThresholdInput(String(result.data.expiryThresholdDays));
      setMilestones([...result.data.contractReminderDays].sort((a, b) => b - a));
      setToastMessage(result.message);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể cập nhật cấu hình.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setBannerError(null);
    setThresholdError(null);
    setMilestoneError(null);
    setResetting(true);
    try {
      const result = await resetContractReminderSettings();
      setEnabled(result.data.contractReminderEnabled);
      setThresholdInput(String(result.data.expiryThresholdDays));
      setMilestones([...result.data.contractReminderDays].sort((a, b) => b - a));
      setToastMessage(result.message);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể khôi phục cấu hình mặc định.');
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="hs-card">
        <p className="hs-muted">Đang tải cấu hình theo dõi và nhắc hợp đồng...</p>
      </div>
    );
  }

  return (
    <form className="hs-card" onSubmit={handleSubmit} noValidate>
      <div className="hs-section-head">
        <div>
          <h2 className="hs-section-title">Cài đặt hợp đồng &amp; Nhắc nhở</h2>
          <p className="hs-section-desc">
            Thiết lập ngưỡng ngày đánh dấu hợp đồng sắp hết hạn và các mốc tự động gửi nhắc nhở (áp dụng cho báo cáo và lịch quét nhắc tự động hằng ngày).
          </p>
        </div>
      </div>

      {toastMessage && (
        <div className="hs-alert hs-alert-success" role="status">
          {toastMessage}
        </div>
      )}

      {bannerError && (
        <div className="hs-alert hs-alert-error" role="alert">
          {bannerError}
        </div>
      )}

      <div className="hs-toggle-row">
        <div>
          <div className="hs-toggle-title">Nhắc hợp đồng sắp hết hạn tự động</div>
          <div className="hs-hint">
            Khi bật, hệ thống sẽ tự động gửi thông báo đếm lùi trước ngày hết hạn hợp đồng theo các mốc bên dưới.
          </div>
        </div>
        <label className="hs-switch" aria-label="Bật hoặc tắt nhắc hợp đồng sắp hết hạn tự động">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked);
              setMilestoneError(null);
            }}
          />
          <span className="hs-switch-slider" />
        </label>
      </div>

      <div className="hs-form-grid">
        <div className="hs-field">
          <label htmlFor="contract-expiry-threshold" className="hs-label">
            Ngưỡng ngày đánh dấu sắp hết hạn <span className="hs-required">*</span>
          </label>
          <div className="hs-input-unit">
            <input
              id="contract-expiry-threshold"
              type="number"
              min={1}
              max={365}
              step={1}
              className={`hs-input${thresholdError ? ' is-error' : ''}`}
              value={thresholdInput}
              onChange={(e) => {
                setThresholdInput(e.target.value);
                if (thresholdError) setThresholdError(null);
              }}
              required
            />
            <span className="hs-unit-label">ngày</span>
          </div>
          <p className="hs-hint">
            Hợp đồng còn thời hạn nhỏ hơn hoặc bằng ngưỡng này sẽ được đánh dấu “Sắp hết hạn” (từ 1 đến 365 ngày).
          </p>
          {thresholdError && (
            <p className="hs-field-error" role="alert">{thresholdError}</p>
          )}
        </div>
      </div>

      <div className={`hs-milestones-box${!enabled ? ' is-disabled' : ''}`}>
        <div className="hs-milestones-head">
          <label htmlFor="contract-new-milestone" className="hs-label">
            Các mốc ngày nhắc nhở đếm lùi
          </label>
          <span className="hs-counter">
            {milestones.length}/{MAX_MILESTONES} mốc
          </span>
        </div>

        <div className="hs-chips-list">
          {milestones.length === 0 ? (
            <span className="hs-hint">Chưa có mốc ngày nào.</span>
          ) : (
            milestones.map((day) => (
              <span key={day} className="hs-chip">
                <span>Trước {day} ngày</span>
                <button
                  type="button"
                  className="hs-chip-remove"
                  disabled={!enabled || saving || resetting}
                  aria-label={`Xóa mốc ${day} ngày`}
                  onClick={() => handleRemoveMilestone(day)}
                >
                  ×
                </button>
              </span>
            ))
          )}
        </div>

        <div className="hs-milestone-add-row">
          <input
            id="contract-new-milestone"
            type="number"
            min={1}
            max={365}
            step={1}
            className="hs-input hs-milestone-input"
            placeholder="Nhập số ngày (vd: 15)"
            disabled={!enabled || milestones.length >= MAX_MILESTONES || saving || resetting}
            value={newDayInput}
            onChange={(e) => {
              setNewDayInput(e.target.value);
              if (milestoneError) setMilestoneError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddMilestone();
              }
            }}
          />
          <button
            type="button"
            className="hs-btn hs-btn-secondary"
            disabled={!enabled || milestones.length >= MAX_MILESTONES || saving || resetting}
            onClick={handleAddMilestone}
          >
            Thêm mốc
          </button>
        </div>

        <p className="hs-hint">
          Tối đa 5 mốc số nguyên dương phân biệt và mỗi mốc không được lớn hơn ngưỡng ngày sắp hết hạn.
        </p>
        {milestoneError && (
          <p className="hs-field-error" role="alert">{milestoneError}</p>
        )}
      </div>

      <div className="hs-footer hs-footer-between">
        <button
          type="button"
          className="hs-btn hs-btn-secondary"
          disabled={saving || resetting}
          onClick={handleReset}
        >
          {resetting ? 'Đang khôi phục...' : 'Khôi phục mặc định'}
        </button>
        <button
          type="submit"
          className="hs-btn hs-btn-primary"
          disabled={saving || resetting}
        >
          {saving ? 'Đang lưu cấu hình...' : 'Lưu cấu hình'}
        </button>
      </div>
    </form>
  );
};
