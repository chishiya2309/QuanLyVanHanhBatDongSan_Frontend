import React, { useEffect, useId, useRef } from 'react';
import type {
  CashVoucherExportOptions,
  CashVoucherExportResult,
  CashVoucherFormat,
  CashVoucherTemplateType,
} from '../../types/cashLedger';
import { buildDocumentTemplateUrl } from '../../utils/documentTemplateNavigation';
import type { VoucherTargetEntry } from '../../hooks/useCashVoucherExport';

interface Props {
  open: boolean;
  target: VoucherTargetEntry | null;
  options: CashVoucherExportOptions | null;
  expectedTemplateType: CashVoucherTemplateType;
  selectedVersionId: string;
  selectedFormat: CashVoucherFormat;
  loadingOptions: boolean;
  previewBusy: boolean;
  exportBusy: boolean;
  missingTemplate: boolean;
  error: string | null;
  previewObjectUrl: string | null;
  exportedResult: CashVoucherExportResult | null;
  exportedPdfObjectUrl: string | null;
  onChangeVersionId: (versionId: string) => void;
  onChangeFormat: (format: CashVoucherFormat) => void;
  onPreview: () => void;
  onExportOfficial: () => void;
  onDownload: () => void;
  onClose: () => void;
  onNavigate?: (url: string) => void;
}

export const CashVoucherExportModal: React.FC<Props> = ({
  open,
  target,
  options,
  expectedTemplateType,
  selectedVersionId,
  selectedFormat,
  loadingOptions,
  previewBusy,
  exportBusy,
  missingTemplate,
  error,
  previewObjectUrl,
  exportedResult,
  exportedPdfObjectUrl,
  onChangeVersionId,
  onChangeFormat,
  onPreview,
  onExportOfficial,
  onDownload,
  onClose,
  onNavigate,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const titleId = useId();
  const templateSelectId = useId();
  const busy = loadingOptions || previewBusy || exportBusy;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open || !target) {
    return <dialog ref={dialogRef} className="cl-voucher-dialog" aria-hidden="true" />;
  }

  const isReceipt = expectedTemplateType === 'RECEIPT';
  const voucherLabel = isReceipt ? 'Phiếu thu' : 'Phiếu chi';
  const activePdfUrl = exportedPdfObjectUrl || previewObjectUrl;
  const isInternalTransfer = target.origin === 'INTERNAL_TRANSFER' || Boolean(target.transferId);
  const manageTemplatesHref = buildDocumentTemplateUrl({ type: expectedTemplateType });

  const handlePrint = () => {
    const frameWindow = iframeRef.current?.contentWindow;
    if (frameWindow) {
      frameWindow.focus();
      frameWindow.print();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="cl-voucher-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (busy) {
          event.preventDefault();
        } else {
          onClose();
        }
      }}
    >
      <div className="cl-voucher-modal">
        <header className="cl-voucher-header">
          <div className="cl-voucher-title-group">
            <h2 id={titleId} className="cl-voucher-title">
              Xuất {voucherLabel}
              {target.voucherCode ? ` · ${target.voucherCode}` : ''}
            </h2>
            <p className="cl-subtitle">
              Kết xuất chứng từ chuẩn in ấn tiếng Việt Unicode từ giao dịch Sổ thu chi.
            </p>
          </div>
          <button
            type="button"
            className="cl-btn"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng hộp thoại xuất chứng từ"
          >
            Đóng
          </button>
        </header>

        {isInternalTransfer && (
          <div className="cl-alert" role="note">
            Giao dịch điều chuyển quỹ nội bộ
            {target.fromSourceName && target.toSourceName
              ? ` (từ ${target.fromSourceName} đến ${target.toSourceName})`
              : ' (kèm thông tin nguồn đi và nguồn đến, không phải thu/chi với khách bên ngoài)'}
            .
          </div>
        )}

        {error && (
          <div className="cl-alert is-error" role="alert">
            <span>{error}</span>
            {missingTemplate && (
              <>
                {' '}
                <a
                  href={manageTemplatesHref}
                  className="cl-link-btn"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      onClose();
                      onNavigate(manageTemplatesHref);
                    }
                  }}
                >
                  Đi tới Quản lý mẫu biểu
                </a>
              </>
            )}
          </div>
        )}

        {loadingOptions ? (
          <div className="cl-empty-box" aria-busy="true">
            Đang tải danh sách mẫu biểu {voucherLabel}...
          </div>
        ) : (
          <div className="cl-voucher-controls">
            <div className="cl-voucher-field">
              <label htmlFor={templateSelectId} className="cl-label">
                Mẫu biểu ({voucherLabel})
              </label>
              <select
                id={templateSelectId}
                className="cl-select"
                value={selectedVersionId}
                disabled={busy || !options || options.templates.length === 0}
                onChange={(e) => onChangeVersionId(e.target.value)}
              >
                {options?.templates.map((tpl) => (
                  <option key={tpl.templateVersionId} value={tpl.templateVersionId}>
                    {tpl.templateName} (v{tpl.versionNo}){tpl.isDefault ? ' — Mặc định' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="cl-voucher-field">
              <span className="cl-label">Định dạng xuất</span>
              <div className="cl-voucher-formats" role="radiogroup" aria-label="Định dạng xuất">
                {(options?.supportedFormats ?? ['PDF', 'DOCX']).map((fmt) => (
                  <label key={fmt} className="cl-voucher-format-option">
                    <input
                      type="radio"
                      name="cash-voucher-format"
                      value={fmt}
                      checked={selectedFormat === fmt}
                      disabled={busy}
                      onChange={() => onChangeFormat(fmt)}
                    />
                    <span>{fmt === 'PDF' ? 'PDF (Chuẩn in ấn)' : 'DOCX'}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="cl-voucher-actions">
          <button
            type="button"
            className="cl-btn"
            disabled={busy || missingTemplate || !selectedVersionId}
            onClick={onPreview}
          >
            {previewBusy ? 'Đang tạo bản xem trước...' : 'Xem trước phiếu'}
          </button>

          <button
            type="button"
            className="cl-btn cl-btn-primary"
            disabled={busy || missingTemplate || !selectedVersionId}
            onClick={onExportOfficial}
          >
            {exportBusy ? 'Đang xuất chứng từ...' : 'Xuất chính thức'}
          </button>
        </div>

        {exportedResult && (
          <div className="cl-voucher-result-bar" role="status">
            <div className="cl-voucher-result-info">
              <strong>{exportedResult.fileName}</strong>
              {exportedResult.reusedFromCache && (
                <span className="cl-badge is-neutral">
                  Đã sử dụng lại bản xuất hợp lệ trước đó
                </span>
              )}
            </div>
            <div className="cl-voucher-result-actions">
              {exportedPdfObjectUrl && (
                <button type="button" className="cl-btn" onClick={handlePrint}>
                  In phiếu
                </button>
              )}
              <button type="button" className="cl-btn cl-btn-primary" onClick={onDownload}>
                Tải xuống
              </button>
            </div>
          </div>
        )}

        {activePdfUrl && (
          <div className="cl-voucher-preview-frame-wrap">
            {previewObjectUrl && !exportedResult && (
              <p className="cl-stat-hint">
                Bản xem trước tạm thời (có dấu chữ chìm, chưa lưu chứng từ chính thức).
              </p>
            )}
            <iframe
              ref={iframeRef}
              src={activePdfUrl}
              title={`Xem trước ${voucherLabel}`}
              className="cl-voucher-preview-frame"
            />
          </div>
        )}
      </div>
    </dialog>
  );
};
