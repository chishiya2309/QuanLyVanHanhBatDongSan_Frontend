import { rentalProfilePath, rentalProfileTitle } from '../../types/rentalProfile';
import React, { useState, useMemo, useEffect } from 'react';
import type { UserProfile, OverviewMetrics } from '../../types/dashboard';
import {
  mockMetrics,
  mockRevenueTrend,
  mockUrgentAlerts,
  mockAttentionRooms,
} from '../../mocks/dashboardMockData';
import { Topbar } from './Topbar';
import { Sidebar } from './Sidebar';
import { HostNotificationDrawer } from './HostNotificationDrawer';
import { NotificationInboxDrawer } from '../notifications/NotificationInboxDrawer';
import { fetchUnreadNotificationCount } from '../../services/notificationInboxApi';
import { useHostNotifications } from '../../hooks/useAutoDraftBilling';
import { QuickActionBar } from './QuickActionBar';
import { MetricSection } from './MetricSection';
import { RevenueCashflowChart } from './RevenueCashflowChart';
import { UrgentTasksList } from './UrgentTasksList';
import { PropertyStatusTable } from './PropertyStatusTable';
import './dashboard.css';

interface DashboardShellProps {
  showFundingSources?: boolean; fundingSourcesActive?: boolean; onNavigateFundingSources?: () => void;
  showRentalProfile?: boolean; rentalProfileActive?: boolean; onNavigateRentalProfile?: () => void;
  showProvisionalCharges?: boolean; provisionalChargesActive?: boolean; provisionalChargesPath?: string; onNavigateProvisionalCharges?: () => void;
  invoiceLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
  billingScheduleLink?: { path: string; label: string; active: boolean; onNavigate?: () => void };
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
  billingScheduleLink,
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
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxUnreadCount, setInboxUnreadCount] = useState(0);
  const hostNotifications = useHostNotifications(user.role === 'HOST');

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

  // Formatted Vietnamese Date
  const todayFormatted = useMemo(() => {
    return new Intl.DateTimeFormat('vi-VN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  }, []);

  // Filter or scale data based on selected property
  const { currentMetrics, currentAlerts, currentRooms, selectedPropertyName } = useMemo(() => {
    const selectedProp = user.managedProperties.find((p) => p.id === selectedPropertyId);
    const propName = selectedProp ? selectedProp.name : 'Tất cả cơ sở';

    if (selectedPropertyId === 'prop_all') {
      return {
        currentMetrics: mockMetrics,
        currentAlerts: mockUrgentAlerts,
        currentRooms: mockAttentionRooms,
        selectedPropertyName: propName,
      };
    }

    if (selectedPropertyId === 'prop_sunrise') {
      const sunriseMetrics: OverviewMetrics = {
        occupancyRate: 93,
        totalRooms: 28,
        occupiedRooms: 26,
        vacantRooms: 2,
        monthlyRevenueActual: 88000000,
        monthlyRevenueExpected: 94000000,
        revenueGrowthMoM: 7.2,
        pendingIssuesCount: 2,
        urgentIssuesCount: 1,
        expiringContractsCount: 4,
        expiringDaysWindow: 30,
      };
      return {
        currentMetrics: sunriseMetrics,
        currentAlerts: mockUrgentAlerts.filter((a) => a.propertyName.includes('Sunrise')),
        currentRooms: mockAttentionRooms.filter((r) => r.propertyName.includes('Sunrise')),
        selectedPropertyName: propName,
      };
    }

    if (selectedPropertyId === 'prop_greenhouse') {
      const greenMetrics: OverviewMetrics = {
        occupancyRate: 93,
        totalRooms: 14,
        occupiedRooms: 13,
        vacantRooms: 1,
        monthlyRevenueActual: 38000000,
        monthlyRevenueExpected: 42000000,
        revenueGrowthMoM: 5.5,
        pendingIssuesCount: 1,
        urgentIssuesCount: 0,
        expiringContractsCount: 2,
        expiringDaysWindow: 30,
      };
      return {
        currentMetrics: greenMetrics,
        currentAlerts: mockUrgentAlerts.filter((a) => a.propertyName.includes('Green')),
        currentRooms: mockAttentionRooms.filter((r) => r.propertyName.includes('Green')),
        selectedPropertyName: propName,
      };
    }

    // prop_tanbinh
    const tanbinhMetrics: OverviewMetrics = {
      occupancyRate: 88,
      totalRooms: 8,
      occupiedRooms: 7,
      vacantRooms: 1,
      monthlyRevenueActual: 19000000,
      monthlyRevenueExpected: 22000000,
      revenueGrowthMoM: 4.1,
      pendingIssuesCount: 1,
      urgentIssuesCount: 0,
      expiringContractsCount: 1,
      expiringDaysWindow: 30,
    };
    return {
      currentMetrics: tanbinhMetrics,
      currentAlerts: mockUrgentAlerts.filter((a) => a.propertyName.includes('Tân Bình')),
      currentRooms: mockAttentionRooms.filter((r) => r.propertyName.includes('Tân Bình')),
      selectedPropertyName: propName,
    };
  }, [selectedPropertyId, user.managedProperties]);

  const handleQuickAction = (actionKey: string) => {
    if (actionKey === 'record-utilities' && showMeterReadings) { onNavigateMeterReadings?.(); return; }
    const actionTitles: Record<string, string> = {
      'create-contract': 'Mở biểu mẫu tạo Hợp đồng thuê phòng mới',
      'add-tenant': 'Mở biểu mẫu tiếp nhận thông tin Khách thuê mới',
      'record-utilities': 'Mở bảng kê ghi số công tơ Điện & Nước kỳ này',
      'report-issue': 'Mở phiếu tiếp nhận sự cố kỹ thuật & điều phối thợ',
    };
    const title = actionTitles[actionKey] || 'Thao tác nghiệp vụ';
    setToastMessage(`Đã chọn: "${title}"`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const isCustomView = autoDraftJobsActive || billingScheduleLink?.active || invoiceLink?.active || rentalProfileActive || fundingSourcesActive || provisionalChargesActive || meterReadingsActive || hostAccountsActive || assetsActive || propertiesActive || roomsActive || financeActive || cashLedgerActive || expenseBreakdownActive || profitLossActive || occupancyAnalysisActive || occupancyActive || expiringLeasesActive || servicesActive || customersActive || documentTemplatesActive;

  return (
    <div className={`dashboard-root${hostAccountsActive || autoDraftJobsActive ? ' dashboard-root--admin' : ''}${assetsActive ? ' dashboard-root--assets' : ''}`}>
      {/* Top Navigation */}
      <Topbar
        user={user}
        selectedPropertyId={selectedPropertyId}
        onSelectProperty={setSelectedPropertyId}
        onLogout={onLogout}
        onOpenProfile={onOpenProfile}
        showPropertySwitcher={!isCustomView}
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

      {/* Main Layout: Sidebar + Canvas */}
      <button type="button" className="dash-mobile-menu-toggle" aria-expanded={mobileOpen} aria-controls="rentops-navigation" onClick={() => setMobileOpen((open) => !open)}>Điều hướng</button>
      {!mobileOpen && <nav className="dash-mobile-shortcuts asset-mobile-nav" aria-label="Điều hướng nhanh trên thiết bị nhỏ">
        {[
          { label: 'Tổng quan', path: '/', active: !isCustomView && !periodUsagesActive && !contractsActive && !rentalContractsActive, action: onNavigateOverview, show: true },
          { label: 'Tài sản', path: '/assets', active: assetsActive, action: onNavigateAssets, show: showAssets },
          { label: 'Khách thuê', path: '/customers', active: customersActive, action: onNavigateCustomers, show: showCustomers },
          { label: 'Ghi chỉ số', path: '/meter-readings', active: meterReadingsActive, action: onNavigateMeterReadings, show: showMeterReadings },
          { label: 'Số lượng, phí & giảm trừ', path: '/period-usages', active: periodUsagesActive, action: onNavigatePeriodUsages, show: showPeriodUsages },
          { label: 'Quản lý nguồn tiền', path: '/funding-sources', active: fundingSourcesActive, action: onNavigateFundingSources, show: showFundingSources },
          { label: rentalProfileTitle, path: rentalProfilePath, active: rentalProfileActive, action: onNavigateRentalProfile, show: showRentalProfile },
          { label: 'Tạm tính dịch vụ', path: provisionalChargesPath, active: provisionalChargesActive, action: onNavigateProvisionalCharges, show: showProvisionalCharges },
          ...(invoiceLink ? [{ ...invoiceLink, action: invoiceLink.onNavigate, show: true }] : []),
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
          showFundingSources={showFundingSources}
          fundingSourcesActive={fundingSourcesActive}
          onNavigateFundingSources={mobileNavigate(onNavigateFundingSources)}
          showRentalProfile={showRentalProfile}
          rentalProfileActive={rentalProfileActive}
          onNavigateRentalProfile={mobileNavigate(onNavigateRentalProfile)}
          showProvisionalCharges={showProvisionalCharges}
          invoiceLink={invoiceLink ? { ...invoiceLink, onNavigate: mobileNavigate(invoiceLink.onNavigate) } : undefined}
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
          {children || (
            <>
              {/* Toast Notification */}
              {toastMessage && (
                <div className="dash-toast" role="status">
                  <span>{toastMessage}</span>
                  <button
                    type="button"
                    onClick={() => setToastMessage(null)}
                    className="dash-toast-close"
                    aria-label="Đóng thông báo"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Context & Greeting Row */}
              <section className="dash-context-row" aria-label="Lời chào và thông tin phiên làm việc">
                <div>
                  <h1 className="greeting-title">
                    Chào buổi sáng, {user.fullName}
                  </h1>
                  <p className="greeting-subtitle">
                    Đang quản lý: <strong style={{ color: 'var(--color-ink)' }}>{selectedPropertyName}</strong> • {todayFormatted}
                  </p>
                </div>

                {/* Quick Action Buttons */}
                <QuickActionBar onActionClick={handleQuickAction} />
              </section>

              {/* Metric KPIs Strip */}
              <MetricSection metrics={currentMetrics} />

              {/* Analytics (Chart) & Alerts Grid */}
              <section className="analytics-alerts-grid" aria-label="Thống kê tài chính và cảnh báo">
                <RevenueCashflowChart data={mockRevenueTrend} />
                <UrgentTasksList alerts={currentAlerts} />
              </section>

              {/* Property Status Table */}
              <PropertyStatusTable rooms={currentRooms} />
            </>
          )}
        </main>
      </div>
    </div>
  );
};
