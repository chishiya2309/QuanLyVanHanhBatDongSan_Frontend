import { useEffect, useState } from 'react';
import { fetchPublicPaymentInvoice, formatVietQrAmount } from '../../services/vietQrPaymentApi';
import type { PublicPaymentInvoice } from '../../services/vietQrPaymentApi';
import { draftDate } from './invoiceDraftFormat';
import VietQrPayment from './VietQrPayment';
import '../provisional/provisionalCharges.css';

export default function PublicPaymentPage({ token }: { token?: string }) {
  const [invoice, setInvoice] = useState<PublicPaymentInvoice>();
  const [failure, setFailure] = useState('');
  const [retryable, setRetryable] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetchPublicPaymentInvoice(token, controller.signal).then(
      value => {
        if (controller.signal.aborted) return;
        setInvoice(value);
        setFailure('');
      },
      error => {
        if (controller.signal.aborted) return;
        const canRetry = error instanceof TypeError || error.status >= 500;
        if (!canRetry) setInvoice(undefined);
        setFailure(error instanceof TypeError ? 'Không thể tải hóa đơn. Vui lòng kiểm tra kết nối và thử lại.' : error.message);
        setRetryable(canRetry);
      },
    );
    return () => controller.abort();
  }, [token, version]);

  function refresh() {
    setFailure('');
    setVersion(current => current + 1);
  }

  return (
    <main className="vietqr-public">
      <h1>{invoice ? 'Hóa đơn ' + invoice.invoiceNumber : 'Thanh toán hóa đơn'}</h1>
      {!token && <p role="alert">Liên kết thanh toán không hợp lệ.</p>}
      {failure && (
        <div role="alert" className="vietqr-error">
          <p>{failure}</p>
          {retryable && <button className="pc-button" type="button" onClick={refresh}>Thử lại</button>}
        </div>
      )}
      {token && !invoice && !failure && <p role="status">Đang tải chi tiết hóa đơn…</p>}
      {token && invoice && (
        <>
          <dl className="vietqr-public-facts">
            <div><dt>Phòng</dt><dd>{[invoice.roomCode, invoice.buildingName].filter(Boolean).join(' – ')}</dd></div>
            {invoice.maskedCustomerName && <div><dt>Khách thuê</dt><dd>{invoice.maskedCustomerName}</dd></div>}
            {invoice.dueDate && <div><dt>Hạn thanh toán</dt><dd>{draftDate(invoice.dueDate)}</dd></div>}
            <div><dt>Còn phải trả</dt><dd>{formatVietQrAmount(invoice.remaining)}</dd></div>
          </dl>
          <VietQrPayment
            entry={{ token }}
            invoiceNumber={invoice.invoiceNumber}
            remaining={invoice.remaining}
            transferable
            transfer={invoice.transfer}
            pending={invoice.displayStatus === 'PENDING_CONFIRMATION'}
            pendingAmount={invoice.pendingProofAmount}
            onSubmitted={amount => {
              setInvoice(current => current && { ...current, displayStatus: 'PENDING_CONFIRMATION', pendingProofAmount: amount });
              refresh();
            }}
            onRefresh={refresh}
          />
        </>
      )}
    </main>
  );
}
