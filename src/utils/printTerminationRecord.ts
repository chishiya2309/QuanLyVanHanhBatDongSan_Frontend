import type { RentalContract, TerminationRecord } from '../types/rentalContract';
import { formatDateDisplay } from './customerValidation';

interface DepositBalanceSummary {
  received: number;
  refunded: number;
}

const escapeHtml = (value: string | number | null | undefined): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatVnd = (amount: number): string =>
  `${Math.round(amount).toLocaleString('vi-VN')} đ`;

/**
 * Opens a clean A4 print-ready liquidation & financial settlement document.
 * Returns false if the browser blocked the popup window.
 */
export function printTerminationRecord(
  contract: RentalContract,
  record: TerminationRecord,
  balance?: DepositBalanceSummary,
): boolean {
  const printWindow = window.open('', '_blank', 'width=900,height=1050');
  if (!printWindow) {
    return false;
  }

  const hostName = contract.partySnapshot?.hostName || 'Bên cho thuê';
  const hostAddress = contract.partySnapshot?.hostAddress || 'Chưa cập nhật';
  const customerName = contract.partySnapshot?.customerName || contract.customerName || record.customerName || '---';
  const customerPhone = contract.partySnapshot?.phone || contract.customerPhone || 'Chưa cập nhật';
  const customerIdentity = contract.partySnapshot?.identityNo || 'Chưa cập nhật';

  const roomCode = record.roomCode || contract.currentRoomCode || contract.roomCode || '---';
  const roomName = record.roomName || contract.currentRoomName || contract.roomName || '';
  const roomLabel = roomName ? `${roomCode} - ${roomName}` : roomCode;

  const depositHeld = Number(record.depositHeld ?? 0);
  const debtRemaining = Number(record.debtRemaining ?? 0);
  const deductionAmount = Number(record.deductionAmount ?? 0);
  const refundDue = Number(record.refundDue ?? 0);
  const refundedSoFar = balance ? Number(balance.refunded ?? 0) : 0;
  const remainingRefund = refundDue > 0 ? Math.max(0, refundDue - refundedSoFar) : 0;

  const resultLabel =
    refundDue > 0
      ? 'Số tiền Bên A hoàn trả cho Bên B'
      : refundDue < 0
        ? 'Số tiền Bên B phải nộp bù cho Bên A'
        : 'Kết quả quyết toán (Hai bên tất toán)';

  const refundProgressRow =
    refundDue > 0 && balance
      ? `
        <tr>
          <td>Đã hoàn trả thực tế (theo Sổ thu chi)</td>
          <td class="num">${escapeHtml(formatVnd(refundedSoFar))}</td>
        </tr>
        <tr class="sub-total">
          <td><strong>Còn phải hoàn trả</strong></td>
          <td class="num"><strong>${remainingRefund === 0 ? '0 đ (Đã hoàn đủ)' : escapeHtml(formatVnd(remainingRefund))}</strong></td>
        </tr>
      `
      : '';

  const endedDate = formatDateDisplay(record.endedAt);
  const recordedAtText = record.recordedAt
    ? new Date(record.recordedAt).toLocaleString('vi-VN')
    : '---';

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Biên bản thanh lý - ${escapeHtml(contract.contractNumber)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Georgia, serif;
      color: #111827;
      font-size: 13.5px;
      line-height: 1.55;
      margin: 0;
      padding: 20px;
      background: #fff;
    }
    .sheet { max-width: 760px; margin: 0 auto; }
    .national-header { text-align: center; margin-bottom: 16px; }
    .national-header .republic { font-weight: 700; font-size: 14px; text-transform: uppercase; letter-spacing: 0.3px; }
    .national-header .motto { font-weight: 700; font-size: 13px; margin-top: 2px; }
    .national-header .divider { width: 140px; height: 1px; background: #111827; margin: 6px auto 14px; }
    .doc-title { text-align: center; margin-bottom: 18px; }
    .doc-title h1 { font-size: 17px; margin: 0; text-transform: uppercase; letter-spacing: 0.4px; }
    .doc-title .sub { font-size: 13px; color: #374151; margin-top: 4px; }
    .section { margin-bottom: 14px; }
    .section h2 {
      font-size: 13.5px;
      text-transform: uppercase;
      margin: 0 0 6px;
      padding-bottom: 3px;
      border-bottom: 1px solid #d1d5db;
    }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .party-box { border: 1px solid #d1d5db; border-radius: 4px; padding: 10px 12px; }
    .party-box h3 { font-size: 13px; margin: 0 0 6px; text-transform: uppercase; }
    .kv { margin: 2px 0; }
    .kv .k { color: #4b5563; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid #9ca3af; padding: 7px 10px; vertical-align: top; }
    th { background: #f3f4f6; text-align: left; font-weight: 700; }
    td.num, th.num { text-align: right; white-space: nowrap; }
    tr.total-row td { background: #f9fafb; font-weight: 700; font-size: 14px; }
    tr.sub-total td { background: #fefce8; }
    .note-box { border: 1px solid #d1d5db; border-radius: 4px; padding: 8px 12px; background: #fafafa; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-top: 28px; text-align: center; }
    .sig-title { font-weight: 700; text-transform: uppercase; font-size: 13px; }
    .sig-sub { font-style: italic; font-size: 12px; color: #4b5563; margin-top: 2px; }
    .sig-space { height: 72px; }
    .sig-name { font-weight: 700; }
    .footer-meta { margin-top: 24px; font-size: 11.5px; color: #6b7280; border-top: 1px dashed #d1d5db; padding-top: 6px; display: flex; justify-content: space-between; }
    .print-bar { text-align: right; margin-bottom: 14px; }
    .print-bar button {
      padding: 6px 14px; font-size: 13px; cursor: pointer;
      border: 1px solid #111827; background: #111827; color: #fff; border-radius: 4px;
    }
    @media print {
      body { padding: 0; }
      .print-bar { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="print-bar">
      <button type="button" onclick="window.print()">In / Lưu PDF</button>
    </div>

    <div class="national-header">
      <div class="republic">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div class="motto">Độc lập - Tự do - Hạnh phúc</div>
      <div class="divider"></div>
    </div>

    <div class="doc-title">
      <h1>Biên bản thanh lý hợp đồng thuê &amp; Quyết toán tài chính</h1>
      <div class="sub">
        Căn cứ Hợp đồng thuê số: <strong>${escapeHtml(contract.contractNumber)}</strong>
        &nbsp;|&nbsp; Ngày thanh lý thực tế: <strong>${escapeHtml(endedDate)}</strong>
      </div>
    </div>

    <div class="section grid-2">
      <div class="party-box">
        <h3>Bên A (Bên cho thuê)</h3>
        <div class="kv"><span class="k">Đại diện:</span> <strong>${escapeHtml(hostName)}</strong></div>
        <div class="kv"><span class="k">Địa chỉ:</span> ${escapeHtml(hostAddress)}</div>
      </div>
      <div class="party-box">
        <h3>Bên B (Khách thuê đại diện)</h3>
        <div class="kv"><span class="k">Họ và tên:</span> <strong>${escapeHtml(customerName)}</strong></div>
        <div class="kv"><span class="k">Số điện thoại:</span> ${escapeHtml(customerPhone)}</div>
        <div class="kv"><span class="k">CCCD / CMND:</span> ${escapeHtml(customerIdentity)}</div>
      </div>
    </div>

    <div class="section">
      <h2>1. Thông tin hợp đồng &amp; lý do thanh lý</h2>
      <div class="note-box">
        <div class="kv"><span class="k">Phòng thuê:</span> <strong>${escapeHtml(roomLabel)}</strong></div>
        <div class="kv"><span class="k">Thời hạn hợp đồng ban đầu:</span> ${escapeHtml(formatDateDisplay(contract.startDate))} – ${escapeHtml(formatDateDisplay(contract.endDate))}</div>
        <div class="kv"><span class="k">Ngày kết thúc thực tế:</span> <strong>${escapeHtml(endedDate)}</strong></div>
        <div class="kv"><span class="k">Lý do thanh lý:</span> ${escapeHtml(record.reason)}</div>
      </div>
    </div>

    <div class="section">
      <h2>2. Bảng quyết toán tài chính</h2>
      <table>
        <thead>
          <tr>
            <th>Khoản mục quyết toán</th>
            <th class="num">Số tiền (VNĐ)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Tiền cọc thực giữ (1)</td>
            <td class="num">${escapeHtml(formatVnd(depositHeld))}</td>
          </tr>
          <tr>
            <td>Công nợ tiền phòng &amp; dịch vụ tồn đọng (2)</td>
            <td class="num">- ${escapeHtml(formatVnd(debtRemaining))}</td>
          </tr>
          <tr>
            <td>
              Khấu trừ bồi thường / chi phí phát sinh (3)
              ${record.deductionReason ? `<div style="font-size:12px;color:#4b5563;margin-top:2px;">Diễn giải: ${escapeHtml(record.deductionReason)}</div>` : ''}
            </td>
            <td class="num">- ${escapeHtml(formatVnd(deductionAmount))}</td>
          </tr>
          <tr class="total-row">
            <td>${escapeHtml(resultLabel)} = (1) - (2) - (3)</td>
            <td class="num">${escapeHtml(formatVnd(Math.abs(refundDue)))}</td>
          </tr>
          ${refundProgressRow}
        </tbody>
      </table>
    </div>

    <div class="section">
      <h2>3. Cam kết chung</h2>
      <p style="margin:4px 0;">
        Hai bên thống nhất chấm dứt Hợp đồng thuê số <strong>${escapeHtml(contract.contractNumber)}</strong> kể từ ngày <strong>${escapeHtml(endedDate)}</strong>
        và xác nhận các số liệu quyết toán tài chính nêu trên là chính xác. Biên bản được lập thành 02 (hai) bản có giá trị pháp lý như nhau, mỗi bên giữ 01 (một) bản.
      </p>
    </div>

    <div class="signatures">
      <div>
        <div class="sig-title">Đại diện Bên A (Cho thuê)</div>
        <div class="sig-sub">(Ký và ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(hostName)}</div>
      </div>
      <div>
        <div class="sig-title">Đại diện Bên B (Khách thuê)</div>
        <div class="sig-sub">(Ký và ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(customerName)}</div>
      </div>
    </div>

    <div class="footer-meta">
      <span>Người lập biên bản: ${escapeHtml(record.createdByName || 'Hệ thống')}</span>
      <span>Thời điểm ghi nhận: ${escapeHtml(recordedAtText)}</span>
    </div>
  </div>
</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 250);
  return true;
}
