import React, { useState } from 'react';
import type { UserProfile } from '../../types/dashboard';
import { dashboardMessages } from '../../types/dashboardOverview';
import { useDashboardOverview } from '../../hooks/useDashboardOverview';
import { DashboardFilterBar } from './DashboardFilterBar';
import { DashboardKpiGrid } from './DashboardKpiGrid';
import { DashboardFinanceChart } from './DashboardFinanceChart';
import { DashboardOccupancyChart } from './DashboardOccupancyChart';
import { HostOnboardingGuide } from './HostOnboardingGuide';
import { QuickSetupWizardModal } from '../properties/QuickSetupWizardModal';
import { roomsUrl } from '../../utils/propertyNavigation';
import './dashboardOverview.css';

interface DashboardOverviewPageProps {
  user: UserProfile;
  onNavigatePath?: (path: string) => void;
}

export const DashboardOverviewPage: React.FC<DashboardOverviewPageProps> = ({
  user,
  onNavigatePath,
}) => {
  const isHost = user.role === 'HOST';
  const overview = useDashboardOverview(isHost);
  const [quickSetupOpen, setQuickSetupOpen] = useState(false);

  const navigate = (url: string) => {
    if (onNavigatePath) {
      onNavigatePath(url);
      return;
    }
    window.location.assign(url);
  };

  if (!isHost || overview.forbidden) {
    return (
      <section className="dash-ov-forbidden" role="alert" aria-label="Không có quyền truy cập Dashboard">
        <h1>Không có quyền truy cập</h1>
        <p>{dashboardMessages.forbidden}</p>
      </section>
    );
  }

  const roomStatus = overview.summary?.roomStatusBlock?.data;
  const hasRooms = Boolean(roomStatus && roomStatus.totalActiveRooms > 0);
  const hasOccupiedRooms = Boolean(roomStatus && roomStatus.occupiedRooms > 0);

  return (
    <div className="dash-ov-page">
      <HostOnboardingGuide
        hasRooms={hasRooms}
        hasOccupiedRooms={hasOccupiedRooms}
        onQuickSetupRooms={() => setQuickSetupOpen(true)}
        onNavigate={navigate}
      />

      <DashboardFilterBar
        hostName={user.fullName}
        todayIso={overview.todayIso}
        draftFilter={overview.draftFilter}
        appliedFilter={overview.appliedFilter}
        areas={overview.filterOptions.areas}
        buildings={overview.filteredBuildings}
        fieldErrors={overview.fieldErrors}
        refreshedAtDisplay={overview.refreshedAtDisplay}
        loading={overview.summaryLoading || overview.chartsLoading}
        refreshing={overview.refreshing}
        onSelectPreset={overview.selectPreset}
        onChangeFromDate={overview.setFromDate}
        onChangeToDate={overview.setToDate}
        onSelectArea={overview.selectArea}
        onSelectBuilding={overview.selectBuilding}
        onApply={() => { void overview.applyFilter(); }}
        onResetDefault={() => { void overview.resetDefault(); }}
        onRefresh={() => { void overview.refreshData(); }}
      />

      <DashboardKpiGrid
        summary={overview.summary}
        loading={overview.summaryLoading}
        summaryError={overview.summaryError}
        onRetry={() => { void overview.retrySummary(); }}
        onNavigate={navigate}
      />

      <div className="dash-ov-charts-grid">
        <DashboardFinanceChart
          block={overview.charts?.financeChartBlock ?? null}
          granularity={overview.charts?.granularity ?? null}
          loading={overview.chartsLoading}
          error={overview.chartsError}
          onRetry={() => { void overview.retryCharts(); }}
        />

        <DashboardOccupancyChart
          block={overview.charts?.occupancyChartBlock ?? null}
          granularity={overview.charts?.granularity ?? null}
          loading={overview.chartsLoading}
          error={overview.chartsError}
          onRetry={() => { void overview.retryCharts(); }}
        />
      </div>

      <QuickSetupWizardModal
        open={quickSetupOpen}
        onClose={() => setQuickSetupOpen(false)}
        onSessionExpired={() => navigate('/login')}
        onCompleted={(result) => {
          void overview.refreshData();
          navigate(roomsUrl({ view: 'matrix', buildingId: result.buildingId }));
        }}
      />
    </div>
  );
};
