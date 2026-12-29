import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { InvoiceTransferInfo } from '../../types/invoiceQuery';
import { AuthApiError } from '../../services/authErrors';
import { fetchVietQr, formatVietQrAmount, submitReceipt, vnd } from '../../services/vietQrPaymentApi';
import type { PaymentEntry, ReceiptResult } from '../../services/vietQrPaymentApi';
import './vietQrPayment.css';

const INVALID_IMAGE = 'Vui lòng chọn tệp ảnh (JPG, PNG, WEBP) có dung lượng tối đa 10MB';
const NETWORK_ERROR = 'Kết nối mạng gián đoạn, không thể gửi biên lai. Vui lòng thử lại';
const SUCCESS = 'Đã gửi biên lai thành công! Chủ trọ sẽ xác nhận trong giây lát';
const WAITING_FOR_HOST = 'Đang chờ chủ trọ xác nhận';
const PAYMENT_UNAVAILABLE = 'Hóa đơn này đã hoàn tất thanh toán hoặc không còn hiệu lực';
const MISSING_BANK = 'Chủ trọ chưa cập nhật tài khoản ngân hàng nhận chuyển khoản. Vui lòng liên hệ trực tiếp chủ trọ';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type Props = {
  entry: PaymentEntry;
  invoiceNumber: string;
  remaining: string | null;
  transferable: boolean;
  transfer: InvoiceTransferInfo;
  pending: boolean;
  pendingAmount?: string | null;
  onSubmitted: (amount: string) => void;
  onRefresh: () => void;
};

export default function VietQrPayment({
  entry, invoiceNumber, remaining, transferable, transfer, pending, pendingAmount, onSubmitted, onRefresh,
}: Props) {
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<InvoiceTransferInfo>();
  const [partial, setPartial] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [receipt, setReceipt] = useState<{ file: File; url: string }>();
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<'qr' | 'receipt'>();
  const [result, setResult] = useState<ReceiptResult>();
  const [terminal, setTerminal] = useState(false);
  const request = useRef<AbortController | null>(null);
  const interruptedUpload = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const max = vnd(remaining);
  const amount = pending ? pendingAmount : qr?.amount;
  const showUpload = vnd(amount) > 0n && (pending ? replacing : open);
  const receiptUrl = receipt?.url;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (receiptUrl) URL.revokeObjectURL(receiptUrl); }, [receiptUrl]);

  async function loadQr(custom?: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setOpen(true);
    setQr(undefined);
    setBusy('qr');
    setError('');
    try {
      const response = await fetchVietQr(entry, custom, controller.signal);
      if (!controller.signal.aborted) setQr(response);
    } catch (failure) {
      if (!controller.signal.aborted) handleError(failure, 'Chưa thể tải mã VietQR. Vui lòng thử lại.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(undefined);
    }
  }

  function handleError(failure: unknown, fallback: string) {
    if (failure instanceof AuthApiError) {
      if (failure.message === INVALID_IMAGE || failure.status === 413) {
        setFileError(INVALID_IMAGE);
        return;
      }
      if (failure.status === 410 || failure.status === 404 || failure.message === PAYMENT_UNAVAILABLE) {
        setTerminal(true);
        if (failure.message === PAYMENT_UNAVAILABLE) onRefresh();
      }
      if (failure.status === 409 && (interruptedUpload.current || !failure.message.startsWith('Biên lai này đã được sử dụng'))) {
        onRefresh();
      }
      setError(failure.message);
    } else {
      setError(fallback);
    }
  }

  function resetReceipt() {
    interruptedUpload.current = false;
    setReceipt(undefined);
    setFileError('');
    setError('');
    setWarning('');
    setConfirmed(false);
    if (fileInput.current) fileInput.current.value = '';
  }

  function selectReceipt(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    resetReceipt();
    if (!file) return;
    if (
      file.size === 0 || file.size > MAX_IMAGE_BYTES ||
      !(file.type ? IMAGE_TYPES.includes(file.type) : /\.(jpe?g|png|webp)$/i.test(file.name))
    ) {
      setFileError(INVALID_IMAGE);
      return;
    }
    setReceipt({ file, url: URL.createObjectURL(file) });
  }

  function updateQr() {
    const custom = vnd(amountInput.trim());
    if (custom <= 0n || custom >= max || !/^\d+$/.test(amountInput.trim())) {
      setError('Nhập số nguyên VND lớn hơn 0 và nhỏ hơn dư nợ.');
      return;
    }
    void loadQr(custom.toString());
  }

  function changeAmount(next: string) {
    resetReceipt();
    setQr(undefined);
    setAmountInput(next);
  }

  async function send(confirmMismatch: boolean) {
    if (!receipt || !amount || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy('receipt');
    setError('');
    setConfirmed(confirmMismatch);
    setWarning('');
    try {
      const response = await submitReceipt(entry, {
        file: receipt.file, amount: vnd(amount).toString(), replacePending: pending, confirmMismatch,
      }, controller.signal);
      if (controller.signal.aborted) return;
      if (response.requiresConfirmation || response.status === 'MISMATCH_WARNING') {
        setWarning(response.mismatchWarning || response.message || 'Thông tin trên ảnh cần chủ trọ kiểm tra. Bạn vẫn muốn gửi biên lai này chứ?');
      } else if (response.status === 'SUBMITTED') {
        resetReceipt();
        setResult(response);
        setReplacing(false);
        setQr(undefined);
        setOpen(false);
        onSubmitted(amount);
      } else {
        setError('Chưa thể xác nhận kết quả gửi biên lai. Vui lòng thử lại.');
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (failure instanceof TypeError) interruptedUpload.current = true;
        handleError(failure, failure instanceof TypeError ? NETWORK_ERROR : 'Không thể gửi biên lai. Vui lòng thử lại.');
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(undefined);
    }
  }

  const controlsDisabled = Boolean(busy);
  const fileId = 'vietqr-receipt';
  const errorId = fileId + '-error';
  return (
    <section id="vietqr-payment-section" className="pc-state vietqr uc52-no-print" aria-label="Thanh toán VietQR">
      <h2>Thanh toán hóa đơn</h2>
      {!transferable || max <= 0n ? <p role="status">{PAYMENT_UNAVAILABLE}</p> : !terminal && (
        <>
          {pending ? (
            <>
              <div className="vietqr-status-banner">
                <p role="status" className="vietqr-status-title">{WAITING_FOR_HOST}</p>
                {result && (
                  <p role="status" className="vietqr-status-success">
                    {SUCCESS} {result.matchStatus === 'EXACT_MATCH' ? 'Khớp 100%' : 'Cần kiểm tra'}
                  </p>
                )}
              </div>
              {!replacing && vnd(pendingAmount) > 0n && (
                <button className="pc-button" type="button" onClick={() => {
                  resetReceipt();
                  setReplacing(true);
                }}>Gửi lại biên lai khác</button>
              )}
              {vnd(pendingAmount) <= 0n && (
                <button className="pc-button" type="button" onClick={onRefresh}>Tải lại thông tin biên lai</button>
              )}
            </>
          ) : transfer.status === 'CASH_ONLY' || transfer.status === 'MISSING_INSTRUCTIONS' ? (
            <p role="status">{transfer.status === 'CASH_ONLY' ? transfer.instructionMessage || 'Hóa đơn này chỉ nhận tiền mặt.' : MISSING_BANK}</p>
          ) : !open ? (
            <button className="pc-button pc-button--primary" type="button" onClick={() => void loadQr()}>
              Thanh toán chuyển khoản (VietQR)
            </button>
          ) : (
            <>
              <div className="vietqr-actions">
                {partial ? (
                  <>
                    <label htmlFor="vietqr-amount">Số tiền chuyển (VND)</label>
                    <input id="vietqr-amount" inputMode="numeric" value={amountInput} disabled={controlsDisabled}
                      onChange={event => changeAmount(event.target.value)} />
                    <button className="pc-button" type="button" disabled={controlsDisabled} onClick={updateQr}>Cập nhật mã QR</button>
                    <button className="pc-button" type="button" disabled={controlsDisabled} onClick={() => {
                      resetReceipt();
                      setPartial(false);
                      void loadQr();
                    }}>Thanh toán toàn bộ dư nợ</button>
                  </>
                ) : (
                  <>
                    {!qr && !busy && <button className="pc-button" type="button" onClick={() => void loadQr()}>Tải lại mã QR</button>}
                    {max > 1n && <button className="pc-button" type="button" disabled={controlsDisabled} onClick={() => {
                      changeAmount('');
                      setPartial(true);
                    }}>Thanh toán số tiền khác</button>}
                  </>
                )}
              </div>
              {busy === 'qr' && <p role="status">Đang tải mã VietQR…</p>}
              {qr && <TransferDetails key={qr.amount} transfer={qr} invoiceNumber={invoiceNumber} />}
            </>
          )}
          {showUpload && (
            <div className="vietqr-upload">
              <p className="vietqr-step-label">Bước 2: Tải lên ảnh biên lai sau khi chuyển khoản</p>
              {pending && amount && <p>Số tiền trên biên lai cần thay: <strong>{formatVietQrAmount(amount)}</strong></p>}
              <label htmlFor={fileId}>Tải lên ảnh biên lai chuyển khoản</label>
              <input ref={fileInput} id={fileId} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                disabled={controlsDisabled} aria-invalid={Boolean(fileError)} aria-describedby={fileError ? errorId : undefined}
                onChange={selectReceipt} />
              {fileError && <p id={errorId} role="alert" className="vietqr-error">{fileError}</p>}
              {receipt && (
                <>
                  <p className="vietqr-selected-file" role="status">Đã chọn ảnh: <strong>{receipt.file.name}</strong></p>
                  <img className="vietqr-preview" src={receipt.url} alt="Xem trước ảnh biên lai chuyển khoản" />
                </>
              )}
              <div className="vietqr-actions">
                <button className="pc-button pc-button--primary" type="button" disabled={!receipt || controlsDisabled}
                  onClick={() => void send(confirmed)}>{busy === 'receipt' ? 'Đang gửi biên lai…' : 'Gửi xác nhận thanh toán'}</button>
                {pending && <button className="pc-button" type="button" disabled={controlsDisabled} onClick={() => {
                  resetReceipt();
                  setReplacing(false);
                }}>Hủy thay ảnh</button>}
              </div>
            </div>
          )}
        </>
      )}
      {error && <p role="alert" className="vietqr-error">{error}</p>}
      {warning && <ReceiptWarning warning={warning} onChoose={() => {
        resetReceipt();
        fileInput.current?.focus();
      }} onConfirm={() => void send(true)} />}
    </section>
  );
}

function TransferDetails({ transfer, invoiceNumber }: { transfer: InvoiceTransferInfo; invoiceNumber: string }) {
  const [imageError, setImageError] = useState(false);
  const [feedback, setFeedback] = useState('');
  const image = transfer.png && !imageError ? 'data:image/png;base64,' + transfer.png : undefined;
  const fields = [
    ['Ngân hàng', transfer.bankName],
    ['Số tài khoản', transfer.accountNumber],
    ['Tên chủ tài khoản', transfer.accountHolder],
    ['Số tiền', transfer.amount],
    ['Nội dung', transfer.reference],
  ] as const;

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Đã sao chép ' + label.toLocaleLowerCase('vi-VN') + '.');
    } catch {
      setFeedback('Chưa thể sao chép tự động. Bạn có thể chọn và sao chép thông tin trên màn hình.');
    }
  }

  return (
    <div className="vietqr-transfer">
      <div>
        <p className="vietqr-step-label">Bước 1: Lưu mã QR hoặc sao chép thông tin để chuyển khoản</p>
        {image ? (
          <>
            <img src={image} width="240" height="240" alt="Mã VietQR chuyển khoản" onError={() => setImageError(true)} />
            <a className="pc-button pc-button--primary vietqr-save-btn" href={image} download={invoiceNumber.replace(/[^\p{L}\d_-]/gu, '-') + '-VietQR.png'}>Lưu ảnh mã QR</a>
          </>
        ) : <p role="status">Chưa thể hiển thị ảnh VietQR. Bạn có thể sao chép thông tin để chuyển khoản.</p>}
      </div>
      <dl>
        {fields.map(([label, value]) => value && (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <span>{label === 'Số tiền' ? formatVietQrAmount(value) : value}</span>
              <button className="pc-button" type="button" aria-label={'Sao chép ' + label.toLocaleLowerCase('vi-VN')}
                onClick={() => void copy(label, label === 'Số tiền' ? vnd(value).toString() : value)}>Sao chép</button>
            </dd>
          </div>
        ))}
      </dl>
      <p className="vietqr-feedback" role="status">{feedback}</p>
    </div>
  );
}

function ReceiptWarning({ warning, onChoose, onConfirm }: { warning: string; onChoose: () => void; onConfirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="vietqr-dialog" aria-labelledby="vietqr-warning-title"
      onCancel={event => { event.preventDefault(); onChoose(); }}>
      <h2 id="vietqr-warning-title">Kiểm tra ảnh biên lai</h2>
      <p>{warning}</p>
      <div className="vietqr-actions">
        <button className="pc-button" type="button" autoFocus onClick={onChoose}>Chọn lại ảnh</button>
        <button className="pc-button pc-button--primary" type="button" onClick={onConfirm}>Vẫn gửi biên lai này</button>
      </div>
    </dialog>
  );
}
