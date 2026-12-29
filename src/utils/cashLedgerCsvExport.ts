import type { CashLedgerEntryItem } from '../types/cashLedger';

const ORIGIN_LABELS: Record<string, string> = {
  INVOICE_PAYMENT: 'Thanh toán hóa đơn',
  DEPOSIT_RECEIPT: 'Nhận tiền cọc',
  DEPOSIT_REFUND: 'Hoàn tiền cọc',
  MANUAL: 'Thu chi thủ công',
  REVERSAL: 'Đảo ngược / điều chỉnh',
  INTERNAL_TRANSFER: 'Chuyển quỹ nội bộ',
};

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const PURE_NUMERIC = /^-?\d+(\.\d+)?$/;

export function escapeCsvCell(raw: string | number | bigint | null | undefined): string {
  const text = raw === null || raw === undefined ? '' : String(raw);
  const safeText = FORMULA_TRIGGER.test(text) && !PURE_NUMERIC.test(text) ? `'${text}` : text;
  if (/[",\r\n]/.test(safeText)) {
    return `"${safeText.replace(/"/g, '""')}"`;
  }
  return safeText;
}

function formatOccurredAt(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function resolveScope(entry: CashLedgerEntryItem): string {
  if (entry.scopeLabel?.trim()) return entry.scopeLabel.trim();
  const parts = [entry.buildingName, entry.roomCode ? `Phòng ${entry.roomCode}` : ''].filter(Boolean);
  return parts.length > 0 ? parts.join(' - ') : 'Chi phí chung';
}

export function buildCashLedgerCsv(items: CashLedgerEntryItem[]): string {
  const headers = [
    'Mã phiếu',
    'Thời điểm phát sinh',
    'Loại giao dịch',
    'Nguồn phát sinh',
    'Danh mục',
    'Nguồn tiền',
    'Phạm vi / Tòa nhà / Phòng',
    'Số tiền (VNĐ)',
    'Tính vào lợi nhuận',
    'Ghi chú',
  ];

  const rows = items.map((item) => {
    const signedAmount = item.direction === 'OUT' ? `-${item.amount.toString()}` : item.amount.toString();
    return [
      item.voucherCode || item.id,
      formatOccurredAt(item.occurredAt),
      item.direction === 'IN' ? 'Thu' : 'Chi',
      ORIGIN_LABELS[item.origin] || item.origin,
      item.categoryName || item.category || '',
      item.sourceName || '',
      resolveScope(item),
      signedAmount,
      item.affectsProfit ? 'Có' : 'Không',
      item.note || '',
    ].map(escapeCsvCell).join(',');
  });

  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function buildCashLedgerCsvFilename(fromDate?: string, toDate?: string): string {
  const safeFrom = (fromDate || 'all').replace(/[^0-9-]/g, '') || 'all';
  const safeTo = (toDate || 'all').replace(/[^0-9-]/g, '') || 'all';
  return `so-thu-chi-${safeFrom}_${safeTo}.csv`;
}

export function downloadCashLedgerCsv(
  items: CashLedgerEntryItem[],
  fromDate?: string,
  toDate?: string,
): string {
  const csv = buildCashLedgerCsv(items);
  const fileName = buildCashLedgerCsvFilename(fromDate, toDate);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}
