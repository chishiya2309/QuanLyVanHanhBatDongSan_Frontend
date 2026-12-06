import type {
  ApproveProofPayload,
  ApproveProofResult,
  BatchApproveResult,
  PendingProofFilters,
  PendingProofPage,
  ProofComparisonCard,
  RejectProofPayload,
  RejectProofResult,
} from '../types/paymentProofApproval';
import { authenticatedFetch } from './sessionClient';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export class PaymentProofApprovalApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'PaymentProofApprovalApiError';
    this.status = status;
    this.code = code;
  }
}

interface Envelope<T> {
  status?: number;
  message?: string;
  code?: string;
  data?: T;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await authenticatedFetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  const payload = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!response.ok) {
    const fallback =
      response.status >= 500
        ? 'Không thể xử lý lúc này do lỗi hệ thống. Vui lòng thử lại sau'
        : 'Không thể thực hiện yêu cầu duyệt biên lai.';
    throw new PaymentProofApprovalApiError(
      response.status,
      payload?.message || fallback,
      payload?.code,
    );
  }

  if (!payload || payload.data === undefined) {
    throw new PaymentProofApprovalApiError(
      500,
      'Không thể xử lý lúc này do lỗi hệ thống. Vui lòng thử lại sau',
      'INVALID_RESPONSE',
    );
  }

  return payload.data;
}

export function fetchPendingPaymentProofs(
  filters: PendingProofFilters = {},
  signal?: AbortSignal,
): Promise<PendingProofPage> {
  const params = new URLSearchParams();
  if (filters.buildingId) params.set('buildingId', filters.buildingId);
  if (filters.roomId) params.set('roomId', filters.roomId);
  if (filters.matchStatus) params.set('matchStatus', filters.matchStatus);
  params.set('page', String(filters.page ?? 0));
  params.set('size', String(filters.size ?? 20));
  return requestJson<PendingProofPage>(`/host/payment-proofs/pending?${params.toString()}`, {
    method: 'GET',
    signal,
  });
}

export function fetchProofComparisonCard(
  proofId: string,
  signal?: AbortSignal,
): Promise<ProofComparisonCard> {
  return requestJson<ProofComparisonCard>(
    `/host/payment-proofs/${encodeURIComponent(proofId)}`,
    { method: 'GET', signal },
  );
}

export function approvePaymentProof(
  proofId: string,
  payload?: ApproveProofPayload,
  signal?: AbortSignal,
): Promise<ApproveProofResult> {
  return requestJson<ApproveProofResult>(
    `/host/payment-proofs/${encodeURIComponent(proofId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
      signal,
    },
  );
}

export function batchApprovePaymentProofs(
  proofIds: string[],
  signal?: AbortSignal,
): Promise<BatchApproveResult> {
  return requestJson<BatchApproveResult>('/host/payment-proofs/batch-approve', {
    method: 'POST',
    body: JSON.stringify({ proofIds }),
    signal,
  });
}

export function rejectPaymentProof(
  proofId: string,
  payload: RejectProofPayload,
  signal?: AbortSignal,
): Promise<RejectProofResult> {
  return requestJson<RejectProofResult>(
    `/host/payment-proofs/${encodeURIComponent(proofId)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
  );
}
