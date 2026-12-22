import type { DepositPaymentPayload } from './cashLedger';
import type { ContractParties } from './depositContract';

export type RentalStatus = 'DRAFT' | 'ACTIVE' | 'TERMINATED';
export type SettlementStatus = 'CONFIRMED' | 'SETTLED' | 'CANCELLED';

export interface TerminationRecord {
  id: string;
  rentalContractId: string;
  contractNumber: string;
  customerName?: string;
  roomCode?: string;
  roomName?: string;
  endedAt: string;
  depositHeld: number;
  debtRemaining: number;
  deductionAmount: number;
  deductionReason?: string | null;
  refundDue: number;
  reason: string;
  status: SettlementStatus;
  recordedAt: string;
  createdByName?: string | null;
}

export interface TerminateRentalContractInput {
  endedAt: string;
  debtRemaining?: number;
  deductionAmount?: number;
  deductionReason?: string;
  reason: string;
  refundPayment?: DepositPaymentPayload;
}

export interface RoomTenancy {
  id: string;
  roomId: string;
  roomCode: string;
  roomName: string;
  buildingName?: string;
  fromDate: string;
  toDate?: string;
  rent: number;
  startElectricityIndex?: number;
  startWaterIndex?: number;
  endElectricityIndex?: number;
  endWaterIndex?: number;
  handoverNote?: string;
}

export interface Amendment {
  id: string;
  rentalContractId: string;
  oldEndDate: string;
  newEndDate: string;
  reason: string;
  recordedAt: string;
  createdByName?: string;
}

export interface UnpaidInvoiceSummary {
  invoiceId: string;
  invoiceNumber?: string | null;
  periodFrom?: string | null;
  periodTo?: string | null;
  dueDate?: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID';
}

export interface RentalContract {
  id: string;
  contractNumber: string;
  status: RentalStatus;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  startDate: string;
  endDate: string;
  depositRequired: number;
  depositHeld?: number;
  cycleMonths: number;
  billingAnchor: number;
  note?: string;
  contactInfo?: string;
  billingCycleLocked?: boolean;
  billingCycleLockReason?: string;
  outstandingDebt?: number;
  unpaidInvoices?: UnpaidInvoiceSummary[];
  convertedFromDepositId?: string;
  convertedFromDepositNumber?: string;
  partySnapshot?: ContractParties;
  tenancies: RoomTenancy[];
  amendments?: Amendment[];
  terminationRecord?: TerminationRecord;
  currentRoomId?: string;
  currentRoomCode?: string;
  currentRoomName?: string;
  roomId?: string;
  roomCode?: string;
  roomName?: string;
  buildingName?: string;
  floorLevel?: number;
  currentRent?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConvertDepositToRentalInput {
  startDate: string;
  endDate: string;
  rent: number;
  depositRequired?: number;
  cycleMonths: number;
  billingAnchor: number;
}

export interface CreateRentalContractInput {
  customerId: string;
  roomId: string;
  startDate: string;
  endDate: string;
  rent: number;
  depositRequired: number;
  cycleMonths: number;
  billingAnchor?: number;
  depositPayment?: DepositPaymentPayload;
}

export interface UpdateActiveRentalContractInput {
  depositRequired?: number;
  cycleMonths?: number;
  billingAnchor?: number;
  note?: string;
  contactInfo?: string;
}

export interface ExtendRentalContractInput {
  newEndDate: string;
  reason: string;
}

export interface TransferRoomInput {
  newRoomId: string;
  transferDate: string;
  newRent: number;
  handoverNote?: string;
  oldRoomElectricityIndex?: number;
  oldRoomWaterIndex?: number;
  newRoomElectricityIndex?: number;
  newRoomWaterIndex?: number;
}

export interface RentalContractFilterInput {
  keyword?: string;
  status?: RentalStatus;
  areaId?: string;
  buildingId?: string;
  roomId?: string;
  startDateFrom?: string;
  startDateTo?: string;
  endDateFrom?: string;
  endDateTo?: string;
  page?: number;
  size?: number;
}

export interface ExpiringRentalContract {
  id: string;
  contractNumber: string;
  status: RentalStatus;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  roomId?: string;
  roomCode?: string;
  roomName?: string;
  buildingName?: string;
  startDate: string;
  endDate: string;
  currentRent?: number;
  depositRequired: number;
  cycleMonths: number;
  billingAnchor: number;
  daysRemaining: number;
  urgencyLevel: 'CRITICAL' | 'WARNING' | 'INFO';
  createdAt: string;
}

export interface AvailableRoomForRental {
  id: string;
  code: string;
  name: string;
  buildingId?: string;
  buildingName?: string;
  floorId?: string;
  floorLevel?: number;
  area?: number;
  defaultRent?: number;
  defaultDeposit?: number;
  status: string;
}

export interface AvailableCustomerForRental {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  identityNo?: string;
}

export interface RentalContractRoute {
  action?: 'extend' | 'move-out' | 'terminate';
  roomId?: string;
  buildingId?: string;
  from?: string;
  to?: string;
  dateField?: string;
  payment?: string;
  focus?: string;
  sort?: string;
  direction?: string;
  size?: number;
  keyword?: string;
  status?: RentalStatus;
  page?: number;
  create?: boolean;
  editId?: string;
  detailId?: string;
}

export interface RentalOverview {
  content: RentalContract[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  today: string;
  summary: Record<string, number>;
  buildings: Array<{ id: string; name: string }>;
  balances: Record<string, { received: number; refunded: number }>;
}

export interface PageResponse<T> {
  content: T[];
  totalPages: number;
  totalElements: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
}
