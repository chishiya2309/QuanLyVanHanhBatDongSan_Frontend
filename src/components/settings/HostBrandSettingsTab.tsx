import React, { useEffect, useRef, useState } from 'react';
import {
  BRAND_ERROR_MESSAGES,
  fetchHostBrandSettings,
  HostBrandApiError,
  updateHostBrandSettings,
  uploadHostBrandLogo,
} from '../../services/hostBrandSettingsApi';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const PHONE_REGEX = /^(\+84|0)[0-9]{8,14}$|^\+[1-9][0-9]{7,14}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const HostBrandSettingsTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [businessName, setBusinessName] = useState('');
  const [officeAddress, setOfficeAddress] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoObjectKey, setLogoObjectKey] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [logoError, setLogoError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setBannerError(null);
    fetchHostBrandSettings(ac.signal)
      .then((data) => {
        if (ac.signal.aborted) return;
        setBusinessName(data.businessName || '');
        setOfficeAddress(data.officeAddress || '');
        setBusinessPhone(data.businessPhone || '');
        setBusinessEmail(data.businessEmail || '');
        setLogoUrl(data.logoUrl);
        setLogoObjectKey(data.logoObjectKey);
        setPreviewUrl(data.logoUrl);
        setRemoveLogo(false);
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        setBannerError(err instanceof Error ? err.message : 'Không thể tải thông tin hiển thị của Host.');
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

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setLogoError(null);
    setBannerError(null);

    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) || file.size > MAX_LOGO_BYTES || file.size === 0) {
      setLogoError(BRAND_ERROR_MESSAGES.BRAND_LOGO_INVALID);
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadHostBrandLogo(file);
      setLogoUrl(uploaded.logoUrl);
      setLogoObjectKey(uploaded.logoObjectKey);
      setPreviewUrl(uploaded.previewUrl || uploaded.logoUrl);
      setRemoveLogo(false);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : BRAND_ERROR_MESSAGES.BRAND_LOGO_STORAGE_ERROR);
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveLogo = () => {
    setLogoError(null);
    setLogoUrl(null);
    setLogoObjectKey(null);
    setPreviewUrl(null);
    setRemoveLogo(true);
  };

  const validateClient = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    const trimmedName = businessName.trim();
    const trimmedPhone = businessPhone.trim();
    const trimmedEmail = businessEmail.trim();

    if (!trimmedName) {
      errors.businessName = BRAND_ERROR_MESSAGES.BRAND_NAME_REQUIRED;
    } else if (trimmedName.length > 255) {
      errors.businessName = BRAND_ERROR_MESSAGES.BRAND_NAME_INVALID;
    }

    if (officeAddress.trim().length > 1000) {
      errors.officeAddress = BRAND_ERROR_MESSAGES.BRAND_OFFICE_ADDRESS_INVALID;
    }

    if (!trimmedPhone || !PHONE_REGEX.test(trimmedPhone)) {
      errors.businessPhone = 'Số điện thoại hotline không đúng định dạng (ví dụ: 0901234567 hoặc +84901234567).';
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
      errors.businessEmail = 'Email liên hệ không đúng định dạng.';
    }

    return errors;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBannerError(null);
    setLogoError(null);

    const clientErrors = validateClient();
    setFieldErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSaving(true);
    try {
      const result = await updateHostBrandSettings({
        businessName: businessName.trim(),
        officeAddress: officeAddress.trim(),
        businessPhone: businessPhone.trim(),
        businessEmail: businessEmail.trim().toLowerCase(),
        logoUrl: removeLogo ? null : logoUrl,
        logoObjectKey: removeLogo ? null : logoObjectKey,
        removeLogo,
      });
      setBusinessName(result.data.businessName);
      setOfficeAddress(result.data.officeAddress || '');
      setBusinessPhone(result.data.businessPhone);
      setBusinessEmail(result.data.businessEmail);
      setLogoUrl(result.data.logoUrl);
      setLogoObjectKey(result.data.logoObjectKey);
      setPreviewUrl(result.data.logoUrl);
      setRemoveLogo(false);
      setFieldErrors({});
      setToastMessage(result.message || 'Cập nhật thông tin hiển thị thành công');
    } catch (err) {
      if (err instanceof HostBrandApiError) {
        if (Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        }
        if (err.code === 'BRAND_LOGO_INVALID' || err.code === 'BRAND_LOGO_STORAGE_ERROR') {
          setLogoError(err.message);
        } else {
          setBannerError(err.message);
        }
      } else {
        setBannerError(err instanceof Error ? err.message : 'Không thể cập nhật thông tin hiển thị.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="hs-card">
        <p className="hs-muted">Đang tải thông tin hiển thị của Host...</p>
      </div>
    );
  }

  return (
    <form className="hs-card" onSubmit={handleSubmit} noValidate>
      <div className="hs-section-head">
        <div>
          <h2 className="hs-section-title">Thông tin hiển thị &amp; Thương hiệu</h2>
          <p className="hs-section-desc">
            Thông tin này được in trên hợp đồng, biên bản, hóa đơn và email phát sinh mới. Không làm thay đổi tài khoản đăng nhập hay chứng từ đã xuất trong quá khứ.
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

      <div className="hs-logo-row">
        <div className="hs-logo-preview" aria-label="Xem trước logo thương hiệu">
          {previewUrl ? (
            <img src={previewUrl} alt="Logo thương hiệu Host" className="hs-logo-img" />
          ) : (
            <div className="hs-logo-placeholder">
              <span>Chưa có logo</span>
              <small>Chứng từ sẽ hiển thị dạng văn bản</small>
            </div>
          )}
        </div>

        <div className="hs-logo-actions">
          <div className="hs-logo-buttons">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              className="hs-btn hs-btn-secondary"
              disabled={uploading || saving}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? 'Đang tải lên...' : 'Tải lên logo'}
            </button>
            {previewUrl && (
              <button
                type="button"
                className="hs-btn hs-btn-ghost-danger"
                disabled={uploading || saving}
                onClick={handleRemoveLogo}
              >
                Gỡ bỏ logo
              </button>
            )}
          </div>
          <p className="hs-hint">Hỗ trợ PNG, JPG, JPEG, WEBP. Dung lượng tối đa 2MB.</p>
          {logoError && (
            <p className="hs-field-error" role="alert">{logoError}</p>
          )}
        </div>
      </div>

      <div className="hs-form-grid">
        <div className="hs-field hs-field-full">
          <label htmlFor="brand-business-name" className="hs-label">
            Tên đơn vị / Chủ nhà <span className="hs-required">*</span>
          </label>
          <input
            id="brand-business-name"
            type="text"
            className={`hs-input${fieldErrors.businessName ? ' is-error' : ''}`}
            value={businessName}
            onChange={(e) => {
              setBusinessName(e.target.value);
              if (fieldErrors.businessName) {
                setFieldErrors((prev) => ({ ...prev, businessName: '' }));
              }
            }}
            placeholder="Ví dụ: Hệ thống Căn hộ Dịch vụ RentOps"
            maxLength={255}
            required
          />
          {fieldErrors.businessName && (
            <p className="hs-field-error" role="alert">{fieldErrors.businessName}</p>
          )}
        </div>

        <div className="hs-field hs-field-full">
          <label htmlFor="brand-office-address" className="hs-label">
            Địa chỉ văn phòng
          </label>
          <input
            id="brand-office-address"
            type="text"
            className={`hs-input${fieldErrors.officeAddress ? ' is-error' : ''}`}
            value={officeAddress}
            onChange={(e) => {
              setOfficeAddress(e.target.value);
              if (fieldErrors.officeAddress) {
                setFieldErrors((prev) => ({ ...prev, officeAddress: '' }));
              }
            }}
            placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
            maxLength={1000}
          />
          {fieldErrors.officeAddress && (
            <p className="hs-field-error" role="alert">{fieldErrors.officeAddress}</p>
          )}
        </div>

        <div className="hs-field">
          <label htmlFor="brand-business-phone" className="hs-label">
            Số điện thoại hotline <span className="hs-required">*</span>
          </label>
          <input
            id="brand-business-phone"
            type="tel"
            className={`hs-input${fieldErrors.businessPhone ? ' is-error' : ''}`}
            value={businessPhone}
            onChange={(e) => {
              setBusinessPhone(e.target.value);
              if (fieldErrors.businessPhone) {
                setFieldErrors((prev) => ({ ...prev, businessPhone: '' }));
              }
            }}
            placeholder="0901234567"
            maxLength={16}
            required
          />
          {fieldErrors.businessPhone && (
            <p className="hs-field-error" role="alert">{fieldErrors.businessPhone}</p>
          )}
        </div>

        <div className="hs-field">
          <label htmlFor="brand-business-email" className="hs-label">
            Email liên hệ <span className="hs-required">*</span>
          </label>
          <input
            id="brand-business-email"
            type="email"
            className={`hs-input${fieldErrors.businessEmail ? ' is-error' : ''}`}
            value={businessEmail}
            onChange={(e) => {
              setBusinessEmail(e.target.value);
              if (fieldErrors.businessEmail) {
                setFieldErrors((prev) => ({ ...prev, businessEmail: '' }));
              }
            }}
            placeholder="lienhe@donvicuaban.vn"
            maxLength={254}
            required
          />
          {fieldErrors.businessEmail && (
            <p className="hs-field-error" role="alert">{fieldErrors.businessEmail}</p>
          )}
        </div>
      </div>

      <div className="hs-footer">
        <button
          type="submit"
          className="hs-btn hs-btn-primary"
          disabled={saving || uploading}
        >
          {saving ? 'Đang lưu thay đổi...' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
};
