import { rentalProfilePath, rentalProfileTitle } from '../../types/rentalProfile';
import React, { useCallback, useState, useEffect } from 'react';
import type { UserProfile } from '../../types/dashboard';
import { useConnectionStatus } from '../../hooks/useConnectionStatus';
import { Topbar } from './Topbar';
import { Sidebar } from './Sidebar';
import { HostNotificationDrawer } from './HostNotificationDrawer';
import { NotificationInboxDrawer } from '../notifications/NotificationInboxDrawer';
import { fetchUnreadNotificationCount } from '../../services/notificationInboxApi';
import { useHostNotifications } from '../../hooks/useAutoDraftBilling';
import { useHostNotificationStream, type PaymentProofSubmittedEvent } from '../../hooks/useHostNotificationStream';
import type { ToastNotice } from '../../hooks/usePendingPaymentProofs';
import { PaymentProofToast } from '../payment-proofs/PaymentProofToast';
import { paymentProofUrl } from '../../utils/paymentProofNavigation';
import { DashboardOverviewPage } from './DashboardOverviewPage';
import './dashboard.css';

interface DashboardShellProps {
  showFundingSources?: boolean; fundingSourcesActive?: boolean; onNavigateFundingSources?: () => void;
  showRentalProfile?: boolean; rentalProfileActive?: boolean; onNavigateRentalProfile?: () => void;
  showProvisionalCharges?: boolean; provisionalChargesActive?: boolean; provisionalChargesPath?: string; onNavigateProvisionalCharges?: () => void;
  invoiceLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
  paymentProofsLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
  billingScheduleLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
  onPaymentProofSubmitted?: () => void;
  notificationHistoryLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
  hostSettingsLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
  platformSettingsLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
  onNavigatePath?: (path: string) => void;
  showPeriodUsages?: boolean; periodUsagesActive?: boolean; onNavigatePeriodUsages?: () => void;
  showMeterReadings?: boolean; meterReadingsActive?: boolean; onNavigateMeterReadings?: () => void;
  showServices?: boolean; servicesActive?: boolean; onNavigateServices?: () => void;
  user: UserProfile;
  onLogout: () => void;
  onOpenProfile: () => void;
  children?: React.ReactNode;
  hostAccountsActive?: boolean;
  showHostAccounts?: boolean;
  showAutoDraftJobs?: boolean;
  autoDraftJobsActive?: boolean;
  onNavigateAutoDraftJobs?: () => void;
  assetsActive?: boolean;
  showAssets?: boolean;
  onNavigateAssets?: () => void;
  showProperties?: boolean;
  propertiesActive?: boolean;
  onNavigateProperties?: () => void;
  showRooms?: boolean;
  expiringLeasesActive?: boolean;
  expenseBreakdownActive?: boolean;
  onNavigateExpenseBreakdown?: () => void;
  profitLossActive?: boolean;
  onNavigateProfitLoss?: () => void;
  financeActive?: boolean;
  onNavigateFinance?: () => void;
  cashLedgerActive?: boolean;
  onNavigateCashLedger?: () => void;
  onNavigateExpiringLeases?: () => void;
  occupancyAnalysisActive?: boolean;
  onNavigateOccupancyAnalysis?: () => void;
  occupancyActive?: boolean;
  onNavigateOccupancy?: () => void;
  roomsActive?: boolean;
  onNavigateRooms?: () => void;
  showCustomers?: boolean;
  customersActive?: boolean;
  onNavigateCustomers?: () => void;
  showContracts?: boolean;
  contractsActive?: boolean;
  onNavigateContracts?: () => void;
  rentalContractsActive?: boolean;
  onNavigateRentalContracts?: () => void;
  showDocumentTemplates?: boolean;
  documentTemplatesActive?: boolean;
  onNavigateDocumentTemplates?: () => void;
  onNavigateOverview?: () => void;
  onNavigateHostAccounts?: () => void;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  showFundingSources = false, fundingSourcesActive = false, onNavigateFundingSources,
  showRentalProfile = false, rentalProfileActive = false, onNavigateRentalProfile,
  showProvisionalCharges = false, provisionalChargesActive = false, provisionalChargesPath = '/provisional-charges', onNavigateProvisionalCharges,
  invoiceLink,
  paymentProofsLink,
  billingScheduleLink,
  onPaymentProofSubmitted,
  notificationHistoryLink,
  hostSettingsLink,
  platformSettingsLink,
  onNavigatePath,
  showPeriodUsages = false, periodUsagesActive = false, onNavigatePeriodUsages,
  showMeterReadings = false, meterReadingsActive = false, onNavigateMeterReadings,
  showServices = false, servicesActive = false, onNavigateServices,
  user,
  onLogout,
  onOpenProfile,
  children,
  hostAccountsActive = false,
  showHostAccounts = false,
  showAutoDraftJobs = false,
  autoDraftJobsActive = false,
  onNavigateAutoDraftJobs,
  assetsActive = false,
  showAssets = false,
  onNavigateAssets,
  showProperties = false,
  propertiesActive = false,
  onNavigateProperties,
  showRooms = false,
  expiringLeasesActive = false,
  expenseBreakdownActive = false,
  onNavigateExpenseBreakdown,
  profitLossActive = false,
  onNavigateProfitLoss,
  financeActive = false,
  onNavigateFinance,
  cashLedgerActive = false,
  onNavigateCashLedger,
  onNavigateExpiringLeases,
  occupancyAnalysisActive = false,
  onNavigateOccupancyAnalysis,
  occupancyActive = false,
  onNavigateOccupancy,
  roomsActive = false,
  onNavigateRooms,
  showCustomers = false,
  customersActive = false,
  onNavigateCustomers,
  showContracts = false,
  contractsActive = false,
  rentalContractsActive = false,
  showDocumentTemplates = false,
  documentTemplatesActive = false,
  onNavigateDocumentTemplates,
  onNavigateContracts,
  onNavigateRentalContracts,
  onNavigateOverview,
  onNavigateHostAccounts,
}) => {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('prop_all');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [smallScreen, setSmallScreen] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1024px)').matches);
  useEffect(() => {
    const query = window.matchMedia?.('(max-width: 1024px)');
    const changed = (event: MediaQueryListEvent) => setSmallScreen(event.matches);
    query?.addEventListener('change', changed);
    return () => query?.removeEventListener('change', changed);
  }, []);
  const mobileNavigate = (action?: () => void) => () => { setMobileOpen(false); action?.(); };
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxUnreadCount, setInboxUnreadCount] = useState(0);
  const hostNotifications = useHostNotifications(user.role === 'HOST');
  const [sseToast, setSseToast] = useState<ToastNotice | null>(null);

  const handleSseProofSubmitted = useCallback(
    (event: PaymentProofSubmittedEvent) => {
      hostNotifications.refresh();
      onPaymentProofSubmitted?.();
      setSseToast({
        id: event.notificationId || `${Date.now()}`,
        kind: 'success',
        message: `Phòng ${event.roomCode} đã gửi biên lai thanh toán`,
        actionLabel: 'Đối chiếu ngay',
        onAction: () => {
          onNavigatePath?.(paymentProofUrl(event.proofId));
        },
      });
    },
    [hostNotifications, onPaymentProofSubmitted, onNavigatePath],
  );

  useHostNotificationStream(user.role === 'HOST', handleSseProofSubmitted);

  useEffect(() => {
    if (user.role !== 'HOST' && user.role !== 'CUSTOMER') return;
    const ac = new AbortController();
    fetchUnreadNotificationCount(ac.signal)
      .then(res => {
        if (!ac.signal.aborted) setInboxUnreadCount(res.unreadCount);
      })
      .catch(() => { });
    return () => ac.abort();
  }, [user.role]);

  useEffect(() => {
    const openDrawer = () => {
      if (user.role === 'HOST') {
        setNotificationsOpen(true);
      }
    };
    window.addEventListener('rentops:open-host-notifications', openDrawer);
    return () => window.removeEventListener('rentops:open-host-notifications', openDrawer);
  }, [user.role]);

  const showOverview = user.role === 'HOST';
  const isCustomView = autoDraftJobsActive || billingScheduleLink?.active || paymentProofsLink?.active || invoiceLink?.active || rentalProfileActive || fundingSourcesActive || provisionalChargesActive || meterReadingsActive || hostAccountsActive || assetsActive || propertiesActive || roomsActive || financeActive || cashLedgerActive || expenseBreakdownActive || profitLossActive || occupancyAnalysisActive || occupancyActive || expiringLeasesActive || servicesActive || customersActive || documentTemplatesActive;

  return (
    <div className={`dashboard-root${hostAccountsActive || autoDraftJobsActive ? ' dashboard-root--admin' : ''}${assetsActive ? ' dashboard-root--assets' : ''}`}>
      {/* Top Navigation */}
      <Topbar
        user={user}
        selectedPropertyId={selectedPropertyId}
        onSelectProperty={setSelectedPropertyId}
        onLogout={onLogout}
        onOpenProfile={onOpenProfile}
        showPropertySwitcher={false}
        showNotifications={user.role === 'HOST' || user.role === 'CUSTOMER'}
        unreadNotificationsCount={inboxUnreadCount}
        notificationsOpen={inboxOpen}
        onOpenNotifications={() => setInboxOpen(true)}
        onNavigateOverview={onNavigateOverview}
      />
      {(user.role === 'HOST' || user.role === 'CUSTOMER') && (
        <NotificationInboxDrawer
          open={inboxOpen}
          userRole={user.role}
          onClose={() => setInboxOpen(false)}
          onUnreadCountChange={setInboxUnreadCount}
          onNavigate={onNavigatePath}
        />
      )}
      {user.role === 'HOST' && (
        <HostNotificationDrawer
          open={notificationsOpen}
          items={hostNotifications.items}
          loading={hostNotifications.loading}
          error={hostNotifications.error}
          hasNext={hostNotifications.hasNext}
          markingId={hostNotifications.markingId}
          onClose={() => setNotificationsOpen(false)}
          onMarkAsRead={(id) => void hostNotifications.markAsRead(id)}
          onLoadMore={hostNotifications.loadMore}
          onRefresh={hostNotifications.refresh}
          onNavigate={onNavigatePath}
        />
      )}
      {user.role === 'HOST' && (
        <PaymentProofToast toast={sseToast} onDismiss={() => setSseToast(null)} durationMs={8000} />
      )}

      {/* Main Layout: Sidebar + Canvas */}
      <button type="button" className="dash-mobile-menu-toggle" aria-expanded={mobileOpen} aria-controls="rentops-navigation" onClick={() => setMobileOpen((open) => !open)}>Điều hướng</button>
      {!mobileOpen && <nav className="dash-mobile-shortcuts asset-mobile-nav" aria-label="Điều hướng nhanh trên thiết bị nhỏ">
        {[
          { label: 'Tổng quan', path: '/', active: !isCustomView && !periodUsagesActive && !contractsActive && !rentalContractsActive, action: onNavigateOverview, show: showOverview },
          { label: 'Tài sản', path: '/assets', active: assetsActive, action: onNavigateAssets, show: showAssets },
          { label: 'Khách thuê', path: '/customers', active: customersActive, action: onNavigateCustomers, show: showCustomers },
          { label: 'Ghi chỉ số', path: '/meter-readings', active: meterReadingsActive, action: onNavigateMeterReadings, show: showMeterReadings },
          { label: 'Số lượng, phí & giảm trừ', path: '/period-usages', active: periodUsagesActive, action: onNavigatePeriodUsages, show: showPeriodUsages },
          { label: 'Quản lý nguồn tiền', path: '/funding-sources', active: fundingSourcesActive, action: onNavigateFundingSources, show: showFundingSources },
          { label: rentalProfileTitle, path: rentalProfilePath, active: rentalProfileActive, action: onNavigateRentalProfile, show: showRentalProfile },
          { label: 'Tạm tính dịch vụ', path: provisionalChargesPath, active: provisionalChargesActive, action: onNavigateProvisionalCharges, show: showProvisionalCharges },
          ...(invoiceLink ? [{ ...invoiceLink, action: invoiceLink.onNavigate, show: true }] : []),
          ...(paymentProofsLink ? [{ ...paymentProofsLink, action: paymentProofsLink.onNavigate, show: true }] : []),
          ...(billingScheduleLink ? [{ ...billingScheduleLink, action: billingScheduleLink.onNavigate, show: true }] : []),
          { label: 'Danh mục dịch vụ', path: '/services', active: servicesActive, action: onNavigateServices, show: showServices },
          { label: 'Cơ sở & Tòa nhà', path: '/properties', active: propertiesActive, action: onNavigateProperties, show: propertiesActive },
          {
            label: 'Cơ cấu chi phí', path: '/reports/expense-breakdown', active: expenseBreakdownActive,
            action: onNavigateExpenseBreakdown, show: expenseBreakdownActive
          },
          { label: 'Doanh thu & Lời lỗ', path: '/reports/profit-loss', active: profitLossActive, action: onNavigateProfitLoss, show: profitLossActive },
          { label: 'Sổ thu chi', path: '/cash-ledger', active: cashLedgerActive, action: onNavigateCashLedger, show: cashLedgerActive },
          { label: 'Thu chi & Dòng tiền', path: '/reports/finance', active: financeActive, action: onNavigateFinance, show: financeActive },
          { label: 'Phòng sắp trống', path: '/reports/expiring-leases', active: expiringLeasesActive, action: onNavigateExpiringLeases, show: expiringLeasesActive },
          { label: 'Tỷ lệ lấp đầy', path: '/reports/occupancy-analysis', active: occupancyAnalysisActive, action: onNavigateOccupancyAnalysis, show: occupancyAnalysisActive },
          { label: 'Phân tích phòng trống', path: '/reports/occupancy', active: occupancyActive, action: onNavigateOccupancy, show: occupancyActive },
          { label: 'Mặt bằng & Phòng', path: '/rooms', active: roomsActive, action: onNavigateRooms, show: roomsActive },
          { label: 'Hợp đồng cọc', path: '/deposit-contracts', active: contractsActive, action: onNavigateContracts, show: showContracts },
          { label: 'Hợp đồng thuê', path: '/rental-contracts', active: rentalContractsActive, action: onNavigateRentalContracts, show: showContracts },
          { label: 'Mẫu tài liệu', path: '/document-templates', active: documentTemplatesActive, action: onNavigateDocumentTemplates, show: showDocumentTemplates },
          { label: 'Tài khoản Host', path: '/admin/host-accounts', active: hostAccountsActive, action: onNavigateHostAccounts, show: hostAccountsActive },
        ].filter((item) => item.show).map((item) => <a key={item.path} href={item.path} aria-current={smallScreen && item.active ? 'page' : undefined} onClick={(event) => { if (item.action) { event.preventDefault(); item.action(); } }}>{item.label}</a>)}
      </nav>}
      <div className="dashboard-layout">
        <Sidebar
          showOverview={showOverview}
          showFundingSources={showFundingSources}
          fundingSourcesActive={fundingSourcesActive}
          onNavigateFundingSources={mobileNavigate(onNavigateFundingSources)}
          showRentalProfile={showRentalProfile}
          rentalProfileActive={rentalProfileActive}
          onNavigateRentalProfile={mobileNavigate(onNavigateRentalProfile)}
          showProvisionalCharges={showProvisionalCharges}
          invoiceLink={invoiceLink ? { ...invoiceLink, onNavigate: mobileNavigate(invoiceLink.onNavigate) } : undefined}
          paymentProofsLink={paymentProofsLink ? { ...paymentProofsLink, onNavigate: mobileNavigate(paymentProofsLink.onNavigate) } : undefined}
          notificationHistoryLink={notificationHistoryLink ? { ...notificationHistoryLink, onNavigate: mobileNavigate(notificationHistoryLink.onNavigate) } : undefined}
          hostSettingsLink={hostSettingsLink ? { ...hostSettingsLink, onNavigate: mobileNavigate(hostSettingsLink.onNavigate) } : undefined}
          platformSettingsLink={platformSettingsLink ? { ...platformSettingsLink, onNavigate: mobileNavigate(platformSettingsLink.onNavigate) } : undefined}
          billingScheduleLink={billingScheduleLink ? { ...billingScheduleLink, onNavigate: mobileNavigate(billingScheduleLink.onNavigate) } : undefined}
          provisionalChargesActive={provisionalChargesActive}
          onNavigateProvisionalCharges={mobileNavigate(onNavigateProvisionalCharges)}
          showMeterReadings={showMeterReadings}
          meterReadingsActive={meterReadingsActive}
          onNavigateMeterReadings={mobileNavigate(onNavigateMeterReadings)}
          showPeriodUsages={showPeriodUsages}
          periodUsagesActive={periodUsagesActive}
          onNavigatePeriodUsages={mobileNavigate(onNavigatePeriodUsages)}
          markCurrent={!smallScreen || mobileOpen}
          mobileOpen={mobileOpen}
          showServices={showServices}
          servicesActive={servicesActive}
          onNavigateServices={mobileNavigate(onNavigateServices)}
          showHostAccounts={showHostAccounts}
          hostAccountsActive={hostAccountsActive}
          showAutoDraftJobs={showAutoDraftJobs}
          autoDraftJobsActive={autoDraftJobsActive}
          onNavigateAutoDraftJobs={mobileNavigate(onNavigateAutoDraftJobs)}
          showAssets={showAssets}
          assetsActive={assetsActive}
          onNavigateAssets={mobileNavigate(onNavigateAssets)}
          showProperties={showProperties}
          propertiesActive={propertiesActive}
          onNavigateProperties={mobileNavigate(onNavigateProperties)}
          showRooms={showRooms}
          expiringLeasesActive={expiringLeasesActive}
          expenseBreakdownActive={expenseBreakdownActive}
          onNavigateExpenseBreakdown={onNavigateExpenseBreakdown ? mobileNavigate(onNavigateExpenseBreakdown) : undefined}
          profitLossActive={profitLossActive}
          onNavigateProfitLoss={onNavigateProfitLoss ? mobileNavigate(onNavigateProfitLoss) : undefined}
          financeActive={financeActive}
          onNavigateFinance={onNavigateFinance ? mobileNavigate(onNavigateFinance) : undefined}
          cashLedgerActive={cashLedgerActive}
          onNavigateCashLedger={onNavigateCashLedger ? mobileNavigate(onNavigateCashLedger) : undefined}
          onNavigateExpiringLeases={onNavigateExpiringLeases ? mobileNavigate(onNavigateExpiringLeases) : undefined}
          occupancyAnalysisActive={occupancyAnalysisActive}
          onNavigateOccupancyAnalysis={onNavigateOccupancyAnalysis ? mobileNavigate(onNavigateOccupancyAnalysis) : undefined}
          occupancyActive={occupancyActive}
          onNavigateOccupancy={onNavigateOccupancy ? mobileNavigate(onNavigateOccupancy) : undefined}
          roomsActive={roomsActive}
          onNavigateRooms={mobileNavigate(onNavigateRooms)}
          showCustomers={showCustomers}
          customersActive={customersActive}
          onNavigateCustomers={mobileNavigate(onNavigateCustomers)}
          showContracts={showContracts}
          contractsActive={contractsActive}
          rentalContractsActive={rentalContractsActive}
          showDocumentTemplates={showDocumentTemplates}
          documentTemplatesActive={documentTemplatesActive}
          onNavigateDocumentTemplates={mobileNavigate(onNavigateDocumentTemplates)}
          onNavigateContracts={mobileNavigate(onNavigateContracts)}
          onNavigateRentalContracts={mobileNavigate(onNavigateRentalContracts)}
          onNavigateOverview={mobileNavigate(onNavigateOverview)}
          onNavigateHostAccounts={mobileNavigate(onNavigateHostAccounts)}
        />

        <main className="dash-canvas" id="main-content">
          <ConnectionBanner />
          {children || (
            <DashboardOverviewPage user={user} onNavigatePath={onNavigatePath} />
          )}
        </main>
      </div>
    </div>
  );
};

function ConnectionBanner() {
  const status = useConnectionStatus();
  if (status === 'online') return null;
  return <div className={'dash-connection dash-connection--' + status} role="status">
    {status === 'offline'
      ? 'Bạn đang ngoại tuyến. Một số thao tác cần kết nối Internet.'
      : 'Đã khôi phục kết nối Internet.'}
  </div>;
}
