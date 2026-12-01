import React, { useEffect, useState } from 'react';
import {
  BILLING_SETTINGS_ERRORS,
  fetchHostBillingSettings,
  fetchProratePreview,
  type ProrateMode,
  type ProratePreview,
  resetHostBillingSettings,
  updateHostBillingSettings,
} from '../../services/hostBillingSettingsApi';

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

export const HostBillingSettingsTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [dueDaysInput, setDueDaysInput] = useState('5');
  const [prorateMode, setProrateMode] = useState<ProrateMode>('ACTUAL_MONTH_DAYS');
  const [autoDraft, setAutoDraft] = useState(false);

  const [showExamples, setShowExamples] = useState(false);
  const [loadingExamples, setLoadingExamples] = useState(false);
  const [examples, setExamples] = useState<ProratePreview[] | null>(null);

  const [dueDaysError, setDueDaysError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setBannerError(null);
    fetchHostBillingSettings(ac.signal)
      .then((data) => {
        if (ac.signal.aborted) return;
        setDueDaysInput(String(data.invoiceDueDays));
        setProrateMode(data.prorateMode);
        setAutoDraft(data.autoDraft);
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        setBannerError(err instanceof Error ? err.message : 'Không thể tải cấu hình lập hóa đơn.');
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

  const handleToggleExamples = async () => {
    if (showExamples) {
      setShowExamples(false);
      return;
    }
    setShowExamples(true);
    if (examples) return;
    setLoadingExamples(true);
    try {
      const [feb, mar] = await Promise.all([
        fetchProratePreview(3_000_000, 10, 2026, 2),
        fetchProratePreview(3_000_000, 10, 2026, 3),
      ]);
      setExamples([feb, mar]);
    } catch {
      setExamples([
        {
          monthlyRent: 3_000_000,
          stayedDays: 10,
          year: 2026,
          month: 2,
          daysInMonth: 28,
          actualMonthDaysAmount: 1_071_429,
          thirtyDayMonthAmount: 1_000_000,
        },
        {
          monthlyRent: 3_000_000,
          stayedDays: 10,
          year: 2026,
          month: 3,
          daysInMonth: 31,
          actualMonthDaysAmount: 967_742,
          thirtyDayMonthAmount: 1_000_000,
        },
      ]);
    } finally {
      setLoadingExamples(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBannerError(null);
    setDueDaysError(null);

    const trimmed = dueDaysInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setDueDaysError(BILLING_SETTINGS_ERRORS.BILLING_DUE_DAYS_INVALID);
      return;
    }
    const dueDays = Number(trimmed);
    if (!Number.isInteger(dueDays) || dueDays < 1 || dueDays > 90) {
      setDueDaysError(BILLING_SETTINGS_ERRORS.BILLING_DUE_DAYS_INVALID);
      return;
    }

    setSaving(true);
    try {
      const res = await updateHostBillingSettings({
        invoiceDueDays: dueDays,
        prorateMode,
        autoDraft,
      });
      setDueDaysInput(String(res.data.invoiceDueDays));
      setProrateMode(res.data.prorateMode);
      setAutoDraft(res.data.autoDraft);
      setToastMessage(res.message);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể lưu cấu hình hóa đơn.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setBannerError(null);
    setDueDaysError(null);
    setResetting(true);
    try {
      const res = await resetHostBillingSettings();
      setDueDaysInput(String(res.data.invoiceDueDays));
      setProrateMode(res.data.prorateMode);
      setAutoDraft(res.data.autoDraft);
      setToastMessage(res.message);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể khôi phục cấu hình mặc định.');
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="hs-card">
        <p className="hs-muted">Đang tải cấu hình hóa đơn và tính ngày lẻ...</p>
      </div>
    );
  }

  return (
    <form className="hs-card" onSubmit={handleSubmit} noValidate>
      <div className="hs-section-head">
        <div>
          <h2 className="hs-section-title">Cài đặt hóa đơn &amp; Dòng tiền</h2>
          <p className="hs-section-desc">
            Thiết lập hạn thanh toán, công thức tính tiền phòng ngày lẻ (làm tròn VNĐ) và chế độ tự động lập hóa đơn nháp. Chỉ áp dụng cho hóa đơn tạo mới từ thời điểm lưu.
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

      <div className="hs-form-grid">
        <div className="hs-field">
          <label htmlFor="billing-due-days" className="hs-label">
            Hạn thanh toán hóa đơn <span className="hs-required">*</span>
          </label>
          <div className="hs-input-unit">
            <input
              id="billing-due-days"
              type="number"
              min={1}
              max={90}
              step={1}
              className={`hs-input${dueDaysError ? ' is-error' : ''}`}
              value={dueDaysInput}
              onChange={(e) => {
                setDueDaysInput(e.target.value);
                if (dueDaysError) setDueDaysError(null);
              }}
              required
            />
            <span className="hs-unit-label">ngày từ lúc phát hành</span>
          </div>
          {dueDaysError && (
            <p className="hs-field-error" role="alert">{dueDaysError}</p>
          )}
        </div>
      </div>

      <div className="hs-radio-section">
        <div className="hs-milestones-head">
          <span className="hs-label">Phương thức tính tiền phòng ngày lẻ</span>
          <button
            type="button"
            className="hs-link-btn"
            onClick={handleToggleExamples}
          >
            {showExamples ? 'Ẩn ví dụ minh họa' : 'Xem ví dụ minh họa'}
          </button>
        </div>

        <div className="hs-radio-grid" role="radiogroup" aria-label="Phương thức tính tiền phòng ngày lẻ">
          <label className={`hs-radio-card${prorateMode === 'ACTUAL_MONTH_DAYS' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="prorateMode"
              value="ACTUAL_MONTH_DAYS"
              checked={prorateMode === 'ACTUAL_MONTH_DAYS'}
              onChange={() => setProrateMode('ACTUAL_MONTH_DAYS')}
            />
            <div>
              <div className="hs-radio-title">Theo số ngày thực tế của tháng</div>
              <div className="hs-hint">
                Công thức: Giá thuê tháng × Số ngày ở thực tế / Số ngày thực tế của tháng (28, 29, 30 hoặc 31).
              </div>
            </div>
          </label>

          <label className={`hs-radio-card${prorateMode === 'THIRTY_DAY_MONTH' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="prorateMode"
              value="THIRTY_DAY_MONTH"
              checked={prorateMode === 'THIRTY_DAY_MONTH'}
              onChange={() => setProrateMode('THIRTY_DAY_MONTH')}
            />
            <div>
              <div className="hs-radio-title">Quy đổi tháng 30 ngày cố định</div>
              <div className="hs-hint">
                Công thức: Giá thuê tháng × Số ngày ở thực tế / 30 (đồng nhất đơn giá ngày giữa các tháng).
              </div>
            </div>
          </label>
        </div>

        {showExamples && (
          <div className="hs-preview-box">
            <div className="hs-preview-caption">
              Ví dụ đối chiếu: Giá thuê <strong>3.000.000 đ/tháng</strong>, khách ở <strong>10 ngày</strong> (làm tròn HALF_UP theo VNĐ):
            </div>
            {loadingExamples ? (
              <p className="hs-hint">Đang tính toán ví dụ...</p>
            ) : (
              <table className="hs-preview-table">
                <thead>
                  <tr>
                    <th>Kỳ mẫu</th>
                    <th>Số ngày trong tháng</th>
                    <th>Theo ngày thực tế</th>
                    <th>Quy đổi 30 ngày</th>
                  </tr>
                </thead>
                <tbody>
                  {(examples || []).map((row) => (
                    <tr key={`${row.year}-${row.month}`}>
                      <td>Tháng {row.month}/{row.year}</td>
                      <td>{row.daysInMonth} ngày</td>
                      <td><strong>{formatVnd(row.actualMonthDaysAmount)}</strong></td>
                      <td><strong>{formatVnd(row.thirtyDayMonthAmount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      <div className="hs-toggle-row" style={{ marginTop: 20 }}>
        <div>
          <div className="hs-toggle-title">Tự động tạo hóa đơn nháp khi hợp đồng đến kỳ</div>
          <div className="hs-hint">
            Khi bật, tiến trình nền sẽ tự động khởi tạo hóa đơn nháp cho các hợp đồng đang hiệu lực khi tới ngày chốt kỳ.
          </div>
        </div>
        <label className="hs-switch" aria-label="Bật hoặc tắt tự động tạo hóa đơn nháp">
          <input
            type="checkbox"
            checked={autoDraft}
            onChange={(e) => setAutoDraft(e.target.checked)}
          />
          <span className="hs-switch-slider" />
        </label>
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
