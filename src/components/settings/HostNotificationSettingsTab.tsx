import React, { useEffect, useState } from 'react';
import {
  fetchHostNotificationSettings,
  NOTIFICATION_SETTINGS_ERRORS,
  resetHostNotificationSettings,
  updateHostNotificationSettings,
} from '../../services/hostNotificationSettingsApi';

export const HostNotificationSettingsTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [billingReminderEnabled, setBillingReminderEnabled] = useState(true);
  const [newInvoiceNotificationEnabled, setNewInvoiceNotificationEnabled] = useState(true);
  const [paymentReminderEnabled, setPaymentReminderEnabled] = useState(true);
  const [paymentReminderDaysInput, setPaymentReminderDaysInput] = useState('3');
  const [overdueAlertEnabled, setOverdueAlertEnabled] = useState(true);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [persistedEmailEnabled, setPersistedEmailEnabled] = useState(true);

  const [confirmDisableEmailOpen, setConfirmDisableEmailOpen] = useState(false);
  const [daysError, setDaysError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setBannerError(null);
    fetchHostNotificationSettings(ac.signal)
      .then((data) => {
        if (ac.signal.aborted) return;
        setBillingReminderEnabled(data.billingReminderEnabled);
        setNewInvoiceNotificationEnabled(data.newInvoiceNotificationEnabled);
        setPaymentReminderEnabled(data.paymentReminderEnabled);
        setPaymentReminderDaysInput(String(data.paymentReminderDays));
        setOverdueAlertEnabled(data.overdueAlertEnabled);
        setEmailEnabled(data.emailEnabled);
        setPersistedEmailEnabled(data.emailEnabled);
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        setBannerError(err instanceof Error ? err.message : 'Không thể tải cấu hình thông báo và kênh email.');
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

  const parseDays = (): number | null => {
    const trimmed = paymentReminderDaysInput.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const val = Number(trimmed);
    if (!Number.isInteger(val) || val < 0) return null;
    return val;
  };

  const executeSave = async (days: number) => {
    setSaving(true);
    setConfirmDisableEmailOpen(false);
    try {
      const res = await updateHostNotificationSettings({
        billingReminderEnabled,
        newInvoiceNotificationEnabled,
        paymentReminderEnabled,
        paymentReminderDays: days,
        overdueAlertEnabled,
        emailEnabled,
      });
      setBillingReminderEnabled(res.data.billingReminderEnabled);
      setNewInvoiceNotificationEnabled(res.data.newInvoiceNotificationEnabled);
      setPaymentReminderEnabled(res.data.paymentReminderEnabled);
      setPaymentReminderDaysInput(String(res.data.paymentReminderDays));
      setOverdueAlertEnabled(res.data.overdueAlertEnabled);
      setEmailEnabled(res.data.emailEnabled);
      setPersistedEmailEnabled(res.data.emailEnabled);
      setToastMessage(res.message);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể lưu cấu hình thông báo và kênh email.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBannerError(null);
    setDaysError(null);

    const days = parseDays();
    if (days === null) {
      setDaysError(NOTIFICATION_SETTINGS_ERRORS.PAYMENT_REMINDER_DAYS_INVALID);
      return;
    }

    if (persistedEmailEnabled && !emailEnabled) {
      setConfirmDisableEmailOpen(true);
      return;
    }

    await executeSave(days);
  };

  const handleReset = async () => {
    setBannerError(null);
    setDaysError(null);
    setResetting(true);
    try {
      const res = await resetHostNotificationSettings();
      setBillingReminderEnabled(res.data.billingReminderEnabled);
      setNewInvoiceNotificationEnabled(res.data.newInvoiceNotificationEnabled);
      setPaymentReminderEnabled(res.data.paymentReminderEnabled);
      setPaymentReminderDaysInput(String(res.data.paymentReminderDays));
      setOverdueAlertEnabled(res.data.overdueAlertEnabled);
      setEmailEnabled(res.data.emailEnabled);
      setPersistedEmailEnabled(res.data.emailEnabled);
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
        <p className="hs-muted">Đang tải cấu hình thông báo và kênh email...</p>
      </div>
    );
  }

  return (
    <>
      <form className="hs-card" onSubmit={handleSubmit} noValidate>
        <div className="hs-section-head">
          <div>
            <h2 className="hs-section-title">Cài đặt thông báo &amp; Kênh Email</h2>
            <p className="hs-section-desc">
              Bật/tắt các loại thông báo tự động và kiểm soát kênh gửi Email (Brevo). Kênh thông báo trong ứng dụng (In-App) luôn hoạt động độc lập ngay cả khi tắt Email.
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
            <div className="hs-toggle-title">Nhắc đến kỳ lập hóa đơn (cho Host)</div>
            <div className="hs-hint">
              Gửi thông báo vào 08:00 sáng khi có hợp đồng đến kỳ chốt hóa đơn nhưng chưa phát hành.
            </div>
          </div>
          <label className="hs-switch" aria-label="Bật hoặc tắt nhắc đến kỳ lập hóa đơn">
            <input
              type="checkbox"
              checked={billingReminderEnabled}
              onChange={(e) => setBillingReminderEnabled(e.target.checked)}
            />
            <span className="hs-switch-slider" />
          </label>
        </div>

        <div className="hs-toggle-row">
          <div>
            <div className="hs-toggle-title">Tự động thông báo hóa đơn mới (cho Khách thuê)</div>
            <div className="hs-hint">
              Gửi thông báo ngay khi Host phát hành hóa đơn mới cho khách thuê.
            </div>
          </div>
          <label className="hs-switch" aria-label="Bật hoặc tắt thông báo hóa đơn mới">
            <input
              type="checkbox"
              checked={newInvoiceNotificationEnabled}
              onChange={(e) => setNewInvoiceNotificationEnabled(e.target.checked)}
            />
            <span className="hs-switch-slider" />
          </label>
        </div>

        <div className="hs-toggle-row">
          <div style={{ flex: 1 }}>
            <div className="hs-toggle-title">Nhắc thanh toán trước hạn</div>
            <div className="hs-hint">
              Tự động gửi lời nhắc thanh toán cho khách thuê trước ngày đến hạn hóa đơn.
            </div>
            <div className="hs-inline-days">
              <label htmlFor="payment-reminder-days" className="hs-label">
                Số ngày nhắc trước hạn:
              </label>
              <input
                id="payment-reminder-days"
                type="number"
                min={0}
                step={1}
                className={`hs-input hs-small-number${daysError ? ' is-error' : ''}`}
                disabled={!paymentReminderEnabled}
                value={paymentReminderDaysInput}
                onChange={(e) => {
                  setPaymentReminderDaysInput(e.target.value);
                  if (daysError) setDaysError(null);
                }}
              />
              <span className="hs-unit-label">ngày (0 = nhắc đúng ngày đến hạn)</span>
            </div>
            {daysError && (
              <p className="hs-field-error" role="alert">{daysError}</p>
            )}
          </div>
          <label className="hs-switch" aria-label="Bật hoặc tắt nhắc thanh toán trước hạn">
            <input
              type="checkbox"
              checked={paymentReminderEnabled}
              onChange={(e) => setPaymentReminderEnabled(e.target.checked)}
            />
            <span className="hs-switch-slider" />
          </label>
        </div>

        <div className="hs-toggle-row">
          <div>
            <div className="hs-toggle-title">Cảnh báo hóa đơn quá hạn</div>
            <div className="hs-hint">
              Tự động gửi cảnh báo quá hạn thanh toán cho khách thuê sau ngày đến hạn.
            </div>
          </div>
          <label className="hs-switch" aria-label="Bật hoặc tắt cảnh báo hóa đơn quá hạn">
            <input
              type="checkbox"
              checked={overdueAlertEnabled}
              onChange={(e) => setOverdueAlertEnabled(e.target.checked)}
            />
            <span className="hs-switch-slider" />
          </label>
        </div>

        <div className="hs-toggle-row hs-toggle-row-email">
          <div>
            <div className="hs-toggle-title">Gửi thông báo qua kênh Email</div>
            <div className="hs-hint">
              Khi tắt, hệ thống chỉ gửi thông báo qua chuông ứng dụng (In-App) và không gọi Brevo Email API.
            </div>
          </div>
          <label className="hs-switch" aria-label="Bật hoặc tắt gửi thông báo qua kênh Email">
            <input
              type="checkbox"
              checked={emailEnabled}
              onChange={(e) => setEmailEnabled(e.target.checked)}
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

      {confirmDisableEmailOpen && (
        <div className="hs-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="disable-email-title">
          <div className="hs-modal">
            <h3 id="disable-email-title" className="hs-modal-title">Xác nhận tắt kênh Email</h3>
            <p className="hs-modal-body">
              Khi tắt kênh email, hệ thống sẽ chỉ gửi thông báo qua chuông ứng dụng (In-app). Khách thuê sẽ không nhận được email thông báo hóa đơn hoặc nhắc nợ. Bạn có chắc chắn muốn tắt?
            </p>
            <div className="hs-modal-actions">
              <button
                type="button"
                className="hs-btn hs-btn-secondary"
                onClick={() => setConfirmDisableEmailOpen(false)}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="hs-btn hs-btn-danger"
                onClick={() => {
                  const days = parseDays();
                  if (days !== null) {
                    void executeSave(days);
                  }
                }}
              >
                Xác nhận tắt Email
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
