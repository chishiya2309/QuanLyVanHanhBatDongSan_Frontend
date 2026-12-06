export type InvoiceDispatchChannel = 'IN_APP' | 'EMAIL';

export type InvoiceDispatchStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'PARTIAL_FAILED'
  | 'FAILED';

export const INVOICE_BATCH_SEND_LIMIT = 100;
export const CUSTOM_MESSAGE_MAX_LENGTH = 500;

export interface ChannelOption {
  available: boolean;
  defaultSelected: boolean;
  destination: string | null;
  disabledReason: string | null;
}

export interface ChannelOptions {
  inApp: ChannelOption;
  email: ChannelOption;
}

export interface CostSummaryLine {
  name: string;
  quantity: number | string | null;
  unitPrice: number | string | null;
  amount: number | string | null;
}

export interface SendInvoicePreview {
  invoiceId: string;
  invoiceNumber: string | null;
  roomCode: string | null;
  buildingName: string | null;
  customerId: string;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  billingPeriodFrom: string | null;
  billingPeriodTo: string | null;
  dueDate: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  costSummary: CostSummaryLine[];
  channels: ChannelOptions;
  defaultTitle: string;
  maxCustomMessageLength: number;
  paidResendWarningRequired: boolean;
  paidResendWarningMessage: string | null;
  cooldownActive: boolean;
  cooldownRemainingSeconds: number;
  lastSentAt: string | null;
}

export interface SendInvoicePayload {
  channels: InvoiceDispatchChannel[];
  customMessage?: string;
  confirmPaidResend?: boolean;
}

export interface SendInvoiceDispatchResult {
  dispatchId: string;
  invoiceId: string;
  selectedChannels: InvoiceDispatchChannel[];
  status: InvoiceDispatchStatus;
  paidResend: boolean;
  createdAt: string;
  message: string;
}

export interface BatchEligibleItem {
  invoiceId: string;
  invoiceNumber: string | null;
  roomCode: string | null;
  buildingName: string | null;
  customerName: string | null;
  remainingAmount: number;
  availableChannels: InvoiceDispatchChannel[];
  paidInvoice: boolean;
}

export interface BatchSkippedItem {
  invoiceId: string;
  invoiceNumber: string | null;
  roomCode: string | null;
  reasonCode: string;
  reasonMessage: string;
}

export interface BatchSendPreview {
  totalRequested: number;
  eligibleCount: number;
  skippedCount: number;
  maxCustomMessageLength: number;
  eligibleItems: BatchEligibleItem[];
  skippedItems: BatchSkippedItem[];
}

export interface BatchSendPayload {
  invoiceIds: string[];
  customMessage?: string;
  includePaidInvoices?: boolean;
}

export interface BatchSendItemResult {
  invoiceId: string;
  invoiceNumber: string | null;
  queued: boolean;
  dispatchId: string | null;
  channelsQueued: InvoiceDispatchChannel[];
  skipReasonCode: string | null;
  skipReasonMessage: string | null;
}

export interface BatchSendResult {
  totalRequested: number;
  queuedCount: number;
  skippedCount: number;
  results: BatchSendItemResult[];
}

export interface InvoiceDispatchHistoryItem {
  dispatchId: string;
  sentAt: string;
  sentByAccountId: string;
  sentByName: string;
  selectedChannels: InvoiceDispatchChannel[];
  customMessage: string | null;
  paidResend: boolean;
  status: InvoiceDispatchStatus;
  channelStates: Record<string, string>;
  attemptCount: number;
  lastError: string | null;
  updatedAt: string;
}
