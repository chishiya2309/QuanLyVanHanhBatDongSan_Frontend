export type ProofMatchStatus = 'EXACT_MATCH' | 'NEEDS_REVIEW' | 'NEEDS_MANUAL_CHECK';
export type ProofOcrStatus = 'SUCCESS' | 'UNREADABLE' | 'OCR_UNAVAILABLE';
export type ProofStatus = 'PENDING_HOST_APPROVAL' | 'APPROVED' | 'REJECTED' | 'REPLACED';
export type OverpaymentHandling = 'REFUND_OUTSIDE' | 'CARRY_FORWARD_NEXT_PERIOD';
export type InvoicePaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';

export const QUICK_REJECTION_REASONS: readonly string[] = [
  'Chưa nhận được tiền trong tài khoản',
  'Ảnh biên lai mờ/không đọc được',
  'Chuyển nhầm tài khoản',
];

export const MAX_BATCH_APPROVE_COUNT = 50;

export const MATCH_STATUS_LABELS: Record<ProofMatchStatus, string> = {
  EXACT_MATCH: 'Khớp 100%',
  NEEDS_REVIEW: 'Cần kiểm tra',
  NEEDS_MANUAL_CHECK: 'Kiểm tra thủ công',
};

export const OCR_STATUS_LABELS: Record<ProofOcrStatus, string> = {
  SUCCESS: 'Đã đọc OCR',
  UNREADABLE: 'Ảnh khó đọc',
  OCR_UNAVAILABLE: 'OCR tạm thời không khả dụng',
};

export const OVERPAYMENT_HANDLING_LABELS: Record<OverpaymentHandling, string> = {
  REFUND_OUTSIDE: 'Ghi chú hoàn lại ngoài hệ thống',
  CARRY_FORWARD_NEXT_PERIOD: 'Ghi nhận cấn trừ kỳ sau',
};

export interface PendingProofItem {
  proofId: string;
  invoiceId: string;
  invoiceNumber: string;
  roomId: string;
  roomCode: string;
  buildingId: string;
  buildingName: string;
  customerName: string;
  invoiceTotal: number;
  alreadyPaid: number;
  invoiceRemaining: number;
  submittedAmount: number;
  ocrExtractedAmount: number | null;
  matchStatus: ProofMatchStatus;
  canQuickApprove: boolean;
  createdAt: string;
}

export interface PendingProofPage {
  content: PendingProofItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface BankSourceOption {
  id: string;
  name: string;
  bankCode: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
}

export interface ProofComparisonCard {
  proofId: string;
  status: ProofStatus;
  invoiceId: string;
  invoiceNumber: string;
  dueDate: string | null;
  roomId: string;
  roomCode: string;
  buildingId: string;
  buildingName: string;
  customerId: string | null;
  customerName: string;
  invoiceTotal: number;
  alreadyPaid: number;
  remainingAmount: number;
  submittedAmount: number;
  ocrStatus: ProofOcrStatus;
  ocrExtractedAmount: number | null;
  ocrExtractedAccount: string | null;
  ocrExtractedContent: string | null;
  bankTransactionRef: string | null;
  matchStatus: ProofMatchStatus;
  mismatchDetail: string | null;
  receiptImageUrl: string;
  overpaymentDetected: boolean;
  overpaymentAmount: number;
  defaultBankSourceId: string | null;
  availableBankSources: BankSourceOption[];
  createdAt: string;
}

export interface ApproveProofPayload {
  actualReceivedAmount?: number;
  overpaymentHandling?: OverpaymentHandling;
  overpaymentNote?: string;
  fundingSourceId?: string;
}

export interface ApproveProofResult {
  proofId: string;
  invoiceId: string;
  invoiceNumber: string;
  roomCode: string;
  paymentId: string;
  cashEntryId: string;
  notificationReceiptId: string | null;
  approvedAmount: number;
  paidTotal: number;
  remainingAmount: number;
  invoicePaymentStatus: InvoicePaymentStatus;
  overpaymentAmount: number;
  overpaymentHandling: OverpaymentHandling | null;
  overpaymentNote: string | null;
  approvedAt: string;
  message: string;
}

export interface BatchApproveItemResult {
  proofId: string;
  success: boolean;
  invoiceId: string | null;
  roomCode: string | null;
  paymentId: string | null;
  errorCode: string | null;
  message: string;
}

export interface BatchApproveResult {
  totalRequested: number;
  succeededCount: number;
  failedCount: number;
  results: BatchApproveItemResult[];
}

export interface RejectProofPayload {
  reason: string;
}

export interface RejectProofResult {
  proofId: string;
  invoiceId: string;
  status: ProofStatus;
  rejectionReason: string;
  rejectedAt: string;
  notificationReceiptId: string | null;
  message: string;
}

export interface PendingProofFilters {
  buildingId?: string;
  roomId?: string;
  matchStatus?: ProofMatchStatus;
  page?: number;
  size?: number;
}
