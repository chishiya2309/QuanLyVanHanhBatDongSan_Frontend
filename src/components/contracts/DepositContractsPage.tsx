import { DepositGrid } from './DepositGrid';
import { PropertyToast, type PropertyToastNotice } from '../properties/PropertyToast';
import '../properties/properties.css';
import React, { useState, useEffect, useCallback } from 'react';
import type { DepositContract, DepositContractRoute, DepositOverview } from '../../types/depositContract';
import { getDepositOverview, getDepositContractDetail, DepositContractApiError } from '../../services/depositContractApi';
import { buildDepositContractUrl, depositListParams } from '../../utils/depositContractNavigation';
import { DepositContractModal } from './DepositContractModal';
import { DepositContractDetailDrawer } from './DepositContractDetailDrawer';
import { DocumentExportModal } from './DocumentExportModal';
import { CancelDepositModal } from './CancelDepositModal';
import { ConvertDepositToRentalModal } from './ConvertDepositToRentalModal';
import { DepositCashDrawer } from './DepositCashDrawer';
import type { RentalContract } from '../../types/rentalContract';
import './contracts.css';

interface DepositContractsPageProps {
  route: DepositContractRoute;
  onNavigate: (url: string) => void;
  onSessionExpired: () => void;
}

export const DepositContractsPage: React.FC<DepositContractsPageProps> = ({
  route,
  onNavigate,
  onSessionExpired,
}) => {
  const [overview, setOverview] = useState<DepositOverview>();
  const [loading, setLoading] = useState(true);
  const query = depositListParams(route).toString();
  const requestId = React.useRef(0);

  const [modalOpen, setModalOpen] = useState(Boolean(route.create || route.editId));
  const [contractToEdit, setContractToEdit] = useState<DepositContract | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(Boolean(route.detailId));
  const [detailContract, setDetailContract] = useState<DepositContract | null>(null);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [contractToExport, setContractToExport] = useState<{ id: string } | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [contractToCancel, setContractToCancel] = useState<DepositContract | null>(null);

  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [contractToConvert, setContractToConvert] = useState<DepositContract | null>(null);

  const [depositCashTarget, setDepositCashTarget] = useState<{
    contract: DepositContract;
    mode: 'DEPOSIT_RECEIPT' | 'CANCELLED_DEPOSIT_REFUND';
  } | null>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Fetch contracts
  const loadContracts = useCallback(async () => {
    const id = ++requestId.current;
    try {
      setLoading(true);
      setLoadError(null);
      const result = await getDepositOverview(query);
      if (id === requestId.current) setOverview(result);
    } catch (err) {
      if (id !== requestId.current) return;
      if (err instanceof DepositContractApiError && err.status === 401) {
        onSessionExpired();
      } else {
        const msg = err instanceof Error ? err.message : 'Lỗi khi tải danh sách hợp đồng đặt cọc';
        setLoadError(msg);
        console.error('Lỗi khi tải danh sách hợp đồng đặt cọc:', err);
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [query, onSessionExpired]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadContracts();
    });
    return () => { active = false; };
  }, [loadContracts]);

  // Sync route detailId
  useEffect(() => {
    let active = true;
    if (route.detailId) {
      getDepositContractDetail(route.detailId)
        .then((data) => {
          if (!active) return;
          setDetailContract(data);
          setDrawerOpen(true);
        })
        .catch((err) => {
          if (active && err instanceof DepositContractApiError && err.status === 401) {
            onSessionExpired();
          }
        });
    } else {
      void Promise.resolve().then(() => {
        if (!active) return;
        setDrawerOpen(false);
        setDetailContract(null);
      });
    }
    return () => { active = false; };
  }, [route.detailId, onSessionExpired]);

  // Sync route editId
  useEffect(() => {
    let active = true;
    if (route.editId) {
      getDepositContractDetail(route.editId)
        .then((data) => {
          if (!active) return;
          setContractToEdit(data);
          setModalOpen(true);
        })
        .catch((err) => {
          if (active && err instanceof DepositContractApiError && err.status === 401) {
            onSessionExpired();
          }
        });
    } else if (route.create) {
      void Promise.resolve().then(() => {
        if (!active) return;
        setContractToEdit(null);
        setModalOpen(true);
      });
    } else {
      void Promise.resolve().then(() => {
        if (!active) return;
        setModalOpen(false);
        setContractToEdit(null);
      });
    }
    return () => { active = false; };
  }, [route.editId, route.create, onSessionExpired]);

  const handleOpenCreateModal = () => {
    onNavigate(buildDepositContractUrl({ ...route, create: true, editId: undefined, detailId: undefined }));
  };

  const handleCloseModal = () => {
    onNavigate(buildDepositContractUrl({ ...route, create: undefined, editId: undefined }));
  };

  const handleOpenDetail = (c: DepositContract) => {
    onNavigate(buildDepositContractUrl({ ...route, detailId: c.id, create: undefined, editId: undefined }));
  };

  const handleCloseDetail = () => {
    onNavigate(buildDepositContractUrl({ ...route, detailId: undefined }));
  };

  const handleOpenEdit = (c: DepositContract) => {
    onNavigate(buildDepositContractUrl({ ...route, editId: c.id, create: undefined, detailId: undefined }));
  };

  const handleOpenCancel = (c: DepositContract) => {
    setContractToCancel(c);
    setCancelModalOpen(true);
  };

  const handleCloseCancel = () => {
    setCancelModalOpen(false);
    setContractToCancel(null);
  };

  const handleOpenConvert = (c: DepositContract) => {
    setContractToConvert(c);
    setConvertModalOpen(true);
  };

  const handleCloseConvert = () => {
    setConvertModalOpen(false);
    setContractToConvert(null);
  };

  const handleConvertSuccess = (rental: RentalContract) => {
    setSuccessMessage(
      `Chuyển hợp đồng đặt cọc sang hợp đồng thuê ${rental.contractNumber} thành công! Phòng đã chuyển sang trạng thái Đang thuê.`
    );
    loadContracts();
    setTimeout(() => {
      setSuccessMessage(null);
    }, 5000);
  };

  const handleCancelSuccess = (cancelled: DepositContract) => {
    setSuccessMessage(
      cancelled.roomId
        ? `Hủy hợp đồng đặt cọc ${cancelled.contractNumber} thành công, phòng đã chuyển về trạng thái Đang trống!`
        : `Hủy hợp đồng đặt cọc ${cancelled.contractNumber} thành công!`
    );
    loadContracts();
    setTimeout(() => {
      setSuccessMessage(null);
    }, 4000);
  };

  const [toast, setToast] = useState<PropertyToastNotice | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const handleSaveSuccess = (saved: DepositContract) => {
    setSuccessMessage(null);
    const action = contractToEdit ? 'Cập nhật' : 'Tạo';
    setToast({
      id: Date.now(), kind: 'success',
      message: `${action} hợp đồng đặt cọc thành công! ${saved.contractNumber}`,
      action: { label: 'Xem chi tiết', run: () => handleOpenDetail(saved) },
    });
    if (!contractToEdit) handleOpenDetail(saved);
    loadContracts();
  };

  const cancelBalance = contractToCancel && overview?.balances?.[contractToCancel.id];
  const cash = depositCashTarget && overview?.balances?.[depositCashTarget.contract.id];
  const held = cash ? cash.received - cash.refunded : 0;
  const cashLimit = depositCashTarget && cash
    ? Math.max(0, depositCashTarget.mode === 'DEPOSIT_RECEIPT' ? depositCashTarget.contract.amountRequired - held : held)
    : depositCashTarget?.contract.amountRequired;

  return (
    <div className="contracts-page">
      <PropertyToast notice={toast} durationMs={4000} onDismiss={dismissToast} />
      {/* Tabs navigation between Deposit Contracts & Rental Contracts */}
      <div className="contracts-tabs">
        <button
          type="button"
          className="contracts-tab-btn is-active"
          aria-current="page"
        >
          Hợp đồng đặt cọc
        </button>
        <button
          type="button"
          className="contracts-tab-btn"
          onClick={() => onNavigate('/rental-contracts')}
        >
          Hợp đồng thuê
        </button>
      </div>

      {/* Header */}
      <div className="contract-page-heading">
        <div>
          <h1>Hợp đồng đặt cọc</h1>
          <p>Theo dõi tiền cọc, lịch nhận phòng và chuyển sang hợp đồng thuê.</p>
        </div>

        <button
          type="button"
          className="contract-action-btn btn-primary"
          onClick={handleOpenCreateModal}
          style={{ padding: '8px 16px', fontWeight: 600 }}
        >
          Tạo hợp đồng đặt cọc
        </button>
      </div>

      {/* Success banner */}
      {successMessage && (
        <div className="success-banner" style={{ marginBottom: '16px' }}>
          {successMessage}
        </div>
      )}

      {/* Load error banner */}
      {loadError && (
        <div className="error-banner" style={{ marginBottom: '16px' }}>
          {loadError}
        </div>
      )}

      <DepositGrid route={route} result={overview} loading={loading} failed={!!loadError}
        onRetry={loadContracts} onNavigate={onNavigate} onDetail={handleOpenDetail}
        onEdit={handleOpenEdit} onCancel={handleOpenCancel} onConvert={handleOpenConvert}
        onExport={contract => { setContractToExport(contract); setExportModalOpen(true); }}
        onCash={(contract, mode) => setDepositCashTarget({ contract, mode })} />

      {/* Modal tạo mới / sửa */}
      <DepositContractModal
        isOpen={modalOpen && (route.editId ? contractToEdit?.id === route.editId : !!route.create)}
        onClose={handleCloseModal}
        onSuccess={handleSaveSuccess}
        contractToEdit={contractToEdit}
      />

      {/* Drawer xem chi tiết */}
      <DepositContractDetailDrawer
        isOpen={drawerOpen}
        contract={detailContract}
        balance={detailContract ? overview?.balances?.[detailContract.id] : undefined}
        onClose={handleCloseDetail}
        onEdit={(c) => {
          handleCloseDetail();
          handleOpenEdit(c);
        }}
        onCancel={(c) => {
          handleCloseDetail();
          handleOpenCancel(c);
        }}
        onConvert={(c) => {
          handleCloseDetail();
          handleOpenConvert(c);
        }}
        onExport={(c) => {
          setContractToExport(c);
          setExportModalOpen(true);
        }}
        onRecordDepositCash={(c, mode) => {
          setDepositCashTarget({ contract: c, mode });
        }}
      />

      {/* Modal xác nhận hủy cọc (UC25) */}
      <CancelDepositModal
        isOpen={cancelModalOpen}
        contract={contractToCancel}
        refundable={cancelBalance ? Math.max(0, cancelBalance.received - cancelBalance.refunded) : undefined}
        onClose={handleCloseCancel}
        onSuccess={handleCancelSuccess}
        onSessionExpired={onSessionExpired}
      />

      {/* Modal chuyển đặt cọc thành hợp đồng thuê (UC26) */}
      <ConvertDepositToRentalModal
        isOpen={convertModalOpen}
        contract={contractToConvert}
        onClose={handleCloseConvert}
        onSuccess={handleConvertSuccess}
        onSessionExpired={onSessionExpired}
      />

      <DepositCashDrawer
        isOpen={Boolean(depositCashTarget)}
        mode={depositCashTarget?.mode ?? 'DEPOSIT_RECEIPT'}
        targetId={depositCashTarget?.contract.id ?? null}
        contractNumber={depositCashTarget?.contract.contractNumber ?? ''}
        roomLabel={depositCashTarget ? `${depositCashTarget.contract.roomCode} - ${depositCashTarget.contract.roomName}` : undefined}
        defaultAmount={cashLimit}
        maxAmount={cashLimit}
        onClose={() => setDepositCashTarget(null)}
        onSuccess={() => {
          setSuccessMessage('Đã hạch toán giao dịch tiền cọc vào Sổ thu chi.');
          void loadContracts();
        }}
      />

      {/* Modal Xuất hợp đồng cọc (UC34, UC78, UC79) */}
      <DocumentExportModal
        isOpen={exportModalOpen}
        onClose={() => {
          setExportModalOpen(false);
          setContractToExport(null);
        }}
        sourceType="DEPOSIT"
        sourceId={contractToExport?.id || ''}
      />
    </div>
  );
};

