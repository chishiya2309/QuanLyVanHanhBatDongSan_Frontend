import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { RentalContract, RentalContractRoute, RentalOverview } from '../../types/rentalContract';
import { rentalContractApi, RentalContractApiError } from '../../services/rentalContractApi';
import { buildRentalContractUrl, rentalListParams } from '../../utils/rentalContractNavigation';
import { formatDateDisplay } from '../../utils/customerValidation';
import { PropertyToast, type PropertyToastNotice } from '../properties/PropertyToast';
import { RentalGrid } from './RentalGrid';
import { CreateRentalContractModal } from './CreateRentalContractModal';
import { UpdateRentalContractModal } from './UpdateRentalContractModal';
import { ExtendRentalContractModal } from './ExtendRentalContractModal';
import { TransferRoomModal } from './TransferRoomModal';
import { TerminateRentalContractModal } from './TerminateRentalContractModal';
import { MoveInHandoverModal } from './MoveInHandoverModal';
import { MoveOutHandoverModal } from './MoveOutHandoverModal';
import { RentalContractDetailDrawer } from './RentalContractDetailDrawer';
import { DepositCashDrawer } from './DepositCashDrawer';
import { DocumentExportModal } from './DocumentExportModal';
import type { HandoverReport } from '../../types/handover';
import '../properties/properties.css';
import './contracts.css';

interface RentalContractsPageProps {
  route: RentalContractRoute;
  onNavigate: (url: string) => void;
  onSessionExpired: () => void;
}

export const RentalContractsPage: React.FC<RentalContractsPageProps> = ({
  route,
  onNavigate,
  onSessionExpired,
}) => {
  const [overview, setOverview] = useState<RentalOverview>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const query = rentalListParams(route).toString();
  const requestId = useRef(0);

  const [createModalOpen, setCreateModalOpen] = useState(Boolean(route.create));
  const [editModalOpen, setEditModalOpen] = useState(Boolean(route.editId));
  const [contractToEdit, setContractToEdit] = useState<RentalContract | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(Boolean(route.detailId && !route.action));
  const [detailContract, setDetailContract] = useState<RentalContract | null>(null);

  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [contractToExtend, setContractToExtend] = useState<RentalContract | null>(null);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [contractToTransfer, setContractToTransfer] = useState<RentalContract | null>(null);

  const [terminateModalOpen, setTerminateModalOpen] = useState(false);
  const [contractToTerminate, setContractToTerminate] = useState<RentalContract | null>(null);
  const [initialDeductionReasonForTerminate, setInitialDeductionReasonForTerminate] = useState<string | undefined>(undefined);

  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [contractForHandover, setContractForHandover] = useState<RentalContract | null>(null);

  const [moveOutModalOpen, setMoveOutModalOpen] = useState(false);
  const [contractForMoveOut, setContractForMoveOut] = useState<RentalContract | null>(null);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [contractToExport, setContractToExport] = useState<{ id: string } | null>(null);
  const [terminationRefreshKey, setTerminationRefreshKey] = useState(0);

  const [depositCashTarget, setDepositCashTarget] = useState<{
    contract: RentalContract;
    mode: 'RENTAL_RECEIPT' | 'SETTLEMENT_REFUND';
    targetId: string;
    defaultAmount?: number;
    maxAmount?: number;
  } | null>(null);

  const [toast, setToast] = useState<PropertyToastNotice | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const showSuccessToast = useCallback((message: string, action?: PropertyToastNotice['action']) => {
    setToast({ id: Date.now(), kind: 'success', message, action });
  }, []);

  const loadContracts = useCallback(async () => {
    const id = ++requestId.current;
    try {
      setLoading(true);
      setLoadError(null);
      const data = await rentalContractApi.getRentalOverview(query);
      if (id === requestId.current) setOverview(data);
    } catch (err) {
      if (id !== requestId.current) return;
      if (err instanceof RentalContractApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'Lỗi khi tải danh sách hợp đồng thuê';
      setLoadError(msg);
      console.error('Lỗi khi tải danh sách hợp đồng thuê:', err);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [query, onSessionExpired]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadContracts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadContracts]);

  // Deep-link action (?action=extend|move-out|terminate&detail=id)
  const pendingAction = route.action;
  const pendingContractId = route.detailId;
  useEffect(() => {
    if (!pendingAction || !pendingContractId) return;
    let active = true;
    rentalContractApi
      .getRentalContractDetail(pendingContractId)
      .then((contract) => {
        if (!active) return;
        if (pendingAction === 'extend') {
          setContractToExtend(contract);
          setExtendModalOpen(true);
        } else if (pendingAction === 'move-out') {
          setContractForMoveOut(contract);
          setMoveOutModalOpen(true);
        } else {
          setContractToTerminate(contract);
          setTerminateModalOpen(true);
        }
      })
      .catch(() => {
        if (active) setLoadError('Không thể tải hợp đồng để thực hiện thao tác.');
      })
      .finally(() => {
        if (!active) return;
        const url = new URL(window.location.href);
        if (url.searchParams.get('action') !== pendingAction || url.searchParams.get('detail') !== pendingContractId) return;
        url.searchParams.delete('action');
        url.searchParams.delete('detail');
        window.history.replaceState(window.history.state, '', url);
      });
    return () => { active = false; };
  }, [pendingAction, pendingContractId]);

  // Sync route detailId
  useEffect(() => {
    let active = true;
    if (route.detailId && !route.action) {
      rentalContractApi
        .getRentalContractDetail(route.detailId)
        .then((data) => {
          if (!active) return;
          setDetailContract(data);
          setDrawerOpen(true);
        })
        .catch((err) => {
          if (!active) return;
          console.error('Không tìm thấy chi tiết hợp đồng thuê:', err);
          onNavigate(buildRentalContractUrl({ ...route, detailId: undefined }));
        });
    } else {
      void Promise.resolve().then(() => {
        if (!active) return;
        setDrawerOpen(false);
        setDetailContract(null);
      });
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.detailId, route.action]);

  // Sync route editId
  useEffect(() => {
    let active = true;
    if (route.editId) {
      rentalContractApi
        .getRentalContractDetail(route.editId)
        .then((data) => {
          if (!active) return;
          setContractToEdit(data);
          setEditModalOpen(true);
        })
        .catch((err) => {
          if (!active) return;
          console.error('Không thể tải hợp đồng để chỉnh sửa:', err);
          onNavigate(buildRentalContractUrl({ ...route, editId: undefined }));
        });
    } else {
      void Promise.resolve().then(() => {
        if (!active) return;
        setEditModalOpen(false);
        setContractToEdit(null);
      });
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.editId]);

  // Sync route create
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setCreateModalOpen(Boolean(route.create));
    });
    return () => { active = false; };
  }, [route.create]);

  const handleOpenCreateModal = () => {
    onNavigate(buildRentalContractUrl({ ...route, create: true, editId: undefined, detailId: undefined }));
  };

  const handleCloseCreateModal = () => {
    setCreateModalOpen(false);
    onNavigate(buildRentalContractUrl({ ...route, create: false, roomId: undefined }));
  };

  const handleOpenDetail = (contract: { id: string }) => {
    onNavigate(buildRentalContractUrl({ ...route, detailId: contract.id, create: false, editId: undefined }));
  };

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setDetailContract(null);
    onNavigate(buildRentalContractUrl({ ...route, detailId: undefined }));
  };

  const handleOpenEdit = (contract: { id: string }) => {
    onNavigate(buildRentalContractUrl({ ...route, editId: contract.id, create: false, detailId: undefined }));
  };

  const handleCloseEditModal = () => {
    setEditModalOpen(false);
    setContractToEdit(null);
    onNavigate(buildRentalContractUrl({ ...route, editId: undefined }));
  };

  const handleCreateSuccess = (saved: RentalContract) => {
    showSuccessToast(
      `Lập hợp đồng thuê ${saved.contractNumber} thành công!`,
      { label: 'Xem chi tiết', run: () => handleOpenDetail(saved) }
    );
    void loadContracts();
  };

  const handleUpdateSuccess = (saved: RentalContract) => {
    showSuccessToast(`Cập nhật thông tin hợp đồng thuê ${saved.contractNumber} thành công!`);
    void loadContracts();
  };

  const handleOpenExtend = async (contract: { id: string }) => {
    try {
      const full = await rentalContractApi.getRentalContractDetail(contract.id);
      setContractToExtend(full);
      setExtendModalOpen(true);
    } catch {
      setLoadError('Không thể tải thông tin hợp đồng để gia hạn');
    }
  };

  const handleExtendSuccess = (saved: RentalContract) => {
    showSuccessToast(`Gia hạn hợp đồng ${saved.contractNumber} thành công! Ngày kết thúc mới: ${formatDateDisplay(saved.endDate)}`);
    void loadContracts();
    if (detailContract && detailContract.id === saved.id) {
      setDetailContract(saved);
    }
  };

  const handleOpenTransfer = async (contract: { id: string }) => {
    try {
      const full = await rentalContractApi.getRentalContractDetail(contract.id);
      setContractToTransfer(full);
      setTransferModalOpen(true);
    } catch {
      setLoadError('Không thể tải thông tin hợp đồng để chuyển phòng');
    }
  };

  const handleTransferSuccess = (saved: RentalContract) => {
    showSuccessToast(`Chuyển phòng cho hợp đồng ${saved.contractNumber} thành công! Phòng mới: ${saved.currentRoomCode || ''}`);
    void loadContracts();
    if (detailContract && detailContract.id === saved.id) {
      setDetailContract(saved);
    }
  };

  const handleOpenTerminate = async (contract: { id: string }) => {
    try {
      const full = await rentalContractApi.getRentalContractDetail(contract.id);
      setContractToTerminate(full);
      setTerminateModalOpen(true);
    } catch {
      setLoadError('Không thể tải thông tin hợp đồng để thanh lý');
    }
  };

  const handleTerminateSuccess = (record: { contractNumber: string; refundDue: number }) => {
    showSuccessToast(
      `Thanh lý hợp đồng ${record.contractNumber} thành công! ${record.refundDue > 0
        ? `Số tiền hoàn cọc: ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(record.refundDue)}`
        : record.refundDue < 0
          ? `Số tiền khách nộp bù: ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Math.abs(record.refundDue))}`
          : 'Hai bên đã tất toán đủ tiền cọc và công nợ'
      }`
    );
    void loadContracts();
    setTerminationRefreshKey((k) => k + 1);
    if (detailContract && contractToTerminate && detailContract.id === contractToTerminate.id) {
      rentalContractApi
        .getRentalContractDetail(contractToTerminate.id)
        .then((updated) => setDetailContract(updated))
        .catch(() => { });
    }
  };

  const handleOpenHandover = async (contract: { id: string }) => {
    try {
      const full = await rentalContractApi.getRentalContractDetail(contract.id);
      setContractForHandover(full);
      setHandoverModalOpen(true);
    } catch {
      setLoadError('Không thể tải thông tin hợp đồng để bàn giao nhận phòng');
    }
  };

  const handleHandoverSuccess = (report: HandoverReport) => {
    showSuccessToast(
      report.confirmed
        ? `Xác nhận biên bản bàn giao nhận phòng thành công cho hợp đồng ${report.contractNumber}!`
        : `Lưu nháp biên bản bàn giao nhận phòng thành công cho hợp đồng ${report.contractNumber}!`
    );
    void loadContracts();
    if (detailContract && contractForHandover && detailContract.id === contractForHandover.id) {
      rentalContractApi
        .getRentalContractDetail(contractForHandover.id)
        .then((updated) => setDetailContract(updated))
        .catch(() => { });
    }
  };

  const handleOpenMoveOut = async (contract: { id: string }) => {
    try {
      const full = await rentalContractApi.getRentalContractDetail(contract.id);
      setContractForMoveOut(full);
      setMoveOutModalOpen(true);
    } catch {
      setLoadError('Không thể tải thông tin hợp đồng để bàn giao trả phòng');
    }
  };

  const handleMoveOutSuccess = (report: HandoverReport) => {
    showSuccessToast(
      report.confirmed
        ? `Xác nhận biên bản bàn giao trả phòng thành công cho hợp đồng ${report.contractNumber}!`
        : `Lưu nháp biên bản bàn giao trả phòng thành công cho hợp đồng ${report.contractNumber}!`
    );
    void loadContracts();
    if (detailContract && contractForMoveOut && detailContract.id === contractForMoveOut.id) {
      rentalContractApi
        .getRentalContractDetail(contractForMoveOut.id)
        .then((updated) => setDetailContract(updated))
        .catch(() => { });
    }
  };

  const handleProceedFromMoveOutToTerminate = async (contract: RentalContract, deductionReason?: string) => {
    try {
      const full = await rentalContractApi.getRentalContractDetail(contract.id);
      setContractToTerminate(full);
      setInitialDeductionReasonForTerminate(deductionReason);
      setTerminateModalOpen(true);
    } catch {
      setLoadError('Không thể tải thông tin hợp đồng để chuyển sang thanh lý');
    }
  };

  const openDepositCashForContract = (
    contract: RentalContract,
    mode: 'RENTAL_RECEIPT' | 'SETTLEMENT_REFUND',
    settlementId?: string,
    refundDue?: number
  ) => {
    const bal = overview?.balances?.[contract.id];
    const held = bal ? bal.received - bal.refunded : 0;
    const missing = Math.max(0, (contract.depositRequired ?? 0) - held);
    const defaultAmount = mode === 'SETTLEMENT_REFUND' ? refundDue : (bal ? missing : contract.depositRequired);
    const maxAmount = mode === 'SETTLEMENT_REFUND' ? refundDue : (bal ? missing : contract.depositRequired);

    setDepositCashTarget({
      contract,
      mode,
      targetId: mode === 'SETTLEMENT_REFUND' && settlementId ? settlementId : contract.id,
      defaultAmount,
      maxAmount,
    });
  };

  return (
    <div className="contracts-page">
      <PropertyToast notice={toast} durationMs={4500} onDismiss={dismissToast} />

      {/* Top tabs navigation between Deposit Contracts & Rental Contracts */}
      <div className="contracts-tabs">
        <button
          type="button"
          className="contracts-tab-btn"
          onClick={() => onNavigate('/deposit-contracts')}
        >
          Hợp đồng đặt cọc
        </button>
        <button
          type="button"
          className="contracts-tab-btn is-active"
          aria-current="page"
        >
          Hợp đồng thuê
        </button>
      </div>

      {/* Heading */}
      <div className="contract-page-heading">
        <div>
          <h1>Hợp đồng thuê</h1>
          <p>Quản lý hợp đồng thuê phòng, theo dõi hạn thuê, tiền cọc và bàn giao.</p>
        </div>

        <button
          type="button"
          className="contract-action-btn btn-primary"
          style={{ padding: '9px 16px', fontWeight: 600 }}
          onClick={handleOpenCreateModal}
        >
          Tạo hợp đồng thuê
        </button>
      </div>

      {/* Error banner */}
      {loadError && (
        <div className="error-banner" style={{ marginBottom: '16px' }} role="alert">
          {loadError}
        </div>
      )}

      <RentalGrid
        result={overview}
        route={route}
        loading={loading}
        failed={Boolean(loadError && !overview)}
        onRetry={() => void loadContracts()}
        onNavigate={onNavigate}
        onDetail={handleOpenDetail}
        onEdit={handleOpenEdit}
        onExport={(contract) => {
          setContractToExport(contract);
          setExportModalOpen(true);
        }}
        onExtend={(contract) => void handleOpenExtend(contract)}
        onTransfer={(contract) => void handleOpenTransfer(contract)}
        onHandover={(contract) => void handleOpenHandover(contract)}
        onMoveOut={(contract) => void handleOpenMoveOut(contract)}
        onTerminate={(contract) => void handleOpenTerminate(contract)}
        onRecordDeposit={(contract) => openDepositCashForContract(contract, 'RENTAL_RECEIPT')}
      />

      {/* Modal Lập hợp đồng thuê mới */}
      <CreateRentalContractModal
        isOpen={createModalOpen}
        initialRoomId={route.roomId}
        onClose={handleCloseCreateModal}
        onSuccess={handleCreateSuccess}
        onSessionExpired={onSessionExpired}
      />

      {/* Modal Cập nhật hợp đồng */}
      <UpdateRentalContractModal
        isOpen={editModalOpen}
        onClose={handleCloseEditModal}
        onSuccess={handleUpdateSuccess}
        contract={contractToEdit}
        onSessionExpired={onSessionExpired}
      />

      {/* Drawer Chi tiết hợp đồng */}
      <RentalContractDetailDrawer
        isOpen={drawerOpen}
        onClose={handleCloseDrawer}
        balance={detailContract ? overview?.balances?.[detailContract.id] : undefined}
        today={overview?.today}
        terminationRefreshKey={terminationRefreshKey}
        onEdit={(contract) => {
          handleCloseDrawer();
          handleOpenEdit(contract);
        }}
        onExtend={(contract) => {
          handleCloseDrawer();
          void handleOpenExtend(contract);
        }}
        onTransfer={(contract) => {
          handleCloseDrawer();
          void handleOpenTransfer(contract);
        }}
        onTerminate={(contract) => {
          handleCloseDrawer();
          void handleOpenTerminate(contract);
        }}
        onHandover={(contract) => {
          handleCloseDrawer();
          void handleOpenHandover(contract);
        }}
        onMoveOutHandover={(contract) => {
          handleCloseDrawer();
          void handleOpenMoveOut(contract);
        }}
        onExport={(contract) => {
          setContractToExport(contract);
          setExportModalOpen(true);
        }}
        onRecordDepositCash={openDepositCashForContract}
        contract={detailContract}
      />

      <DepositCashDrawer
        isOpen={Boolean(depositCashTarget)}
        mode={depositCashTarget?.mode ?? 'RENTAL_RECEIPT'}
        targetId={depositCashTarget?.targetId ?? null}
        contractNumber={depositCashTarget?.contract.contractNumber ?? ''}
        roomLabel={depositCashTarget?.contract.currentRoomCode || depositCashTarget?.contract.roomCode || undefined}
        defaultAmount={depositCashTarget?.defaultAmount}
        maxAmount={depositCashTarget?.maxAmount}
        onClose={() => setDepositCashTarget(null)}
        onSuccess={() => {
          showSuccessToast('Đã hạch toán giao dịch tiền cọc vào Sổ thu chi.');
          void loadContracts();
          setTerminationRefreshKey((k) => k + 1);
          if (detailContract?.id) {
            rentalContractApi
              .getRentalContractDetail(detailContract.id)
              .then((updated) => setDetailContract(updated))
              .catch(() => { });
          }
        }}
      />

      {/* Modal Gia hạn hợp đồng thuê */}
      <ExtendRentalContractModal
        isOpen={extendModalOpen}
        onClose={() => {
          setExtendModalOpen(false);
          setContractToExtend(null);
        }}
        onSuccess={handleExtendSuccess}
        contract={contractToExtend}
        onSessionExpired={onSessionExpired}
      />

      {/* Modal Chuyển phòng thuê */}
      <TransferRoomModal
        isOpen={transferModalOpen}
        onClose={() => {
          setTransferModalOpen(false);
          setContractToTransfer(null);
        }}
        onSuccess={handleTransferSuccess}
        contract={contractToTransfer}
        onSessionExpired={onSessionExpired}
      />

      {/* Modal Thanh lý hợp đồng thuê */}
      <TerminateRentalContractModal
        isOpen={terminateModalOpen}
        onClose={() => {
          setTerminateModalOpen(false);
          setContractToTerminate(null);
          setInitialDeductionReasonForTerminate(undefined);
        }}
        onSuccess={handleTerminateSuccess}
        contract={contractToTerminate}
        depositBalance={contractToTerminate ? overview?.balances?.[contractToTerminate.id] : undefined}
        initialDeductionReason={initialDeductionReasonForTerminate}
        onSessionExpired={onSessionExpired}
      />

      {/* Modal Bàn giao nhận phòng */}
      <MoveInHandoverModal
        isOpen={handoverModalOpen}
        onClose={() => {
          setHandoverModalOpen(false);
          setContractForHandover(null);
        }}
        onSuccess={handleHandoverSuccess}
        contract={contractForHandover}
        onSessionExpired={onSessionExpired}
      />

      {/* Modal Bàn giao trả phòng */}
      <MoveOutHandoverModal
        isOpen={moveOutModalOpen}
        onClose={() => {
          setMoveOutModalOpen(false);
          setContractForMoveOut(null);
        }}
        onSuccess={handleMoveOutSuccess}
        contract={contractForMoveOut}
        onSessionExpired={onSessionExpired}
        onProceedToTerminate={handleProceedFromMoveOutToTerminate}
      />

      {/* Modal Xuất hợp đồng thuê */}
      <DocumentExportModal
        isOpen={exportModalOpen}
        onClose={() => {
          setExportModalOpen(false);
          setContractToExport(null);
        }}
        sourceType="RENTAL"
        sourceId={contractToExport?.id || ''}
      />
    </div>
  );
};
