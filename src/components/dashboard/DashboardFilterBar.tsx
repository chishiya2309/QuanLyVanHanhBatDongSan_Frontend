import React from 'react';
import {
  DASHBOARD_PRESETS,
  dashboardMessages,
  type DashboardAppliedFilter,
  type DashboardAreaOption,
  type DashboardBuildingOption,
  type DashboardFieldErrors,
  type DashboardFilterDraft,
  type DashboardPreset,
} from '../../types/dashboardOverview';
import { formatVnDate, getVietnamGreeting } from '../../utils/dashboardValidation';

interface DashboardFilterBarProps {
  hostName: string;
  todayIso: string;
  draftFilter: DashboardFilterDraft;
  appliedFilter: DashboardAppliedFilter | null;
  areas: DashboardAreaOption[];
  buildings: DashboardBuildingOption[];
  fieldErrors: DashboardFieldErrors;
  refreshedAtDisplay: string | null;
  loading: boolean;
  refreshing: boolean;
  onSelectPreset: (preset: DashboardPreset) => void;
  onChangeFromDate: (value: string) => void;
  onChangeToDate: (value: string) => void;
  onSelectArea: (areaId: string) => void;
  onSelectBuilding: (buildingId: string) => void;
  onApply: () => void;
  onResetDefault: () => void;
  onRefresh: () => void;
}

function buildAppliedScopeLabel(applied: DashboardAppliedFilter): string {
  if (applied.buildingName) {
    const suffix = applied.buildingActive === false ? ` (${dashboardMessages.inactiveLabel})` : '';
    const areaPrefix = applied.areaName ? `${applied.areaName} / ` : '';
    return `${areaPrefix}${applied.buildingName}${suffix}`;
  }
  if (applied.areaName) {
    const suffix = applied.areaActive === false ? ` (${dashboardMessages.inactiveLabel})` : '';
    return `${applied.areaName}${suffix}`;
  }
  return 'Toàn bộ bất động sản';
}

export const DashboardFilterBar: React.FC<DashboardFilterBarProps> = ({
  hostName,
  todayIso,
  draftFilter,
  appliedFilter,
  areas,
  buildings,
  fieldErrors,
  refreshedAtDisplay,
  loading,
  refreshing,
  onSelectPreset,
  onChangeFromDate,
  onChangeToDate,
  onSelectArea,
  onSelectBuilding,
  onApply,
  onResetDefault,
  onRefresh,
}) => {
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onApply();
  };

  return (
    <section className="dash-ov-header" aria-label="Bộ lọc và tổng quan Dashboard">
      <div className="dash-ov-title-row">
        <div>
          <h1 className="dash-ov-title">{getVietnamGreeting()}, {hostName}</h1>
          <p className="dash-ov-subtitle">
            <span>Tổng quan vận hành &amp; tài chính</span>
            {appliedFilter && (
              <>
                {' · '}
                <span className="dash-ov-applied-badge" data-testid="applied-filter-label">
                  Đang áp dụng: {formatVnDate(appliedFilter.fromDate)} – {formatVnDate(appliedFilter.toDate)} · {buildAppliedScopeLabel(appliedFilter)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="dash-ov-meta-actions">
          {refreshedAtDisplay && (
            <span className="dash-ov-refreshed" aria-live="polite" data-testid="refreshed-at">
              Cập nhật lúc {refreshedAtDisplay}
            </span>
          )}
          <button
            type="button"
            className="dash-ov-btn dash-ov-btn-ghost"
            onClick={onRefresh}
            disabled={loading || refreshing}
          >
            <svg
              className={`dash-ov-icon ${refreshing ? 'is-spinning' : ''}`}
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6M16.5 3.5v3.5H13" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{refreshing ? 'Đang làm mới...' : 'Làm mới'}</span>
          </button>
        </div>
      </div>

      <form className="dash-ov-filter-bar" onSubmit={handleSubmit} noValidate>
        <div className="dash-ov-presets" role="group" aria-label="Chọn nhanh khoảng thời gian">
          {DASHBOARD_PRESETS.map(item => {
            const active = draftFilter.preset === item.value;
            return (
              <button
                key={item.value}
                type="button"
                className={`dash-ov-preset-btn ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onSelectPreset(item.value)}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="dash-ov-filter-controls">
          <div className="dash-ov-field">
            <label htmlFor="dash-from-date">Từ ngày</label>
            <input
              id="dash-from-date"
              type="date"
              value={draftFilter.fromDate}
              max={todayIso}
              onChange={e => onChangeFromDate(e.target.value)}
              aria-invalid={Boolean(fieldErrors.fromDate)}
              aria-describedby={fieldErrors.fromDate ? 'dash-from-date-err' : undefined}
            />
            {fieldErrors.fromDate && (
              <span id="dash-from-date-err" className="dash-ov-field-error" role="alert">
                {fieldErrors.fromDate}
              </span>
            )}
          </div>

          <div className="dash-ov-field">
            <label htmlFor="dash-to-date">Đến ngày</label>
            <input
              id="dash-to-date"
              type="date"
              value={draftFilter.toDate}
              max={todayIso}
              onChange={e => onChangeToDate(e.target.value)}
              aria-invalid={Boolean(fieldErrors.toDate)}
              aria-describedby={fieldErrors.toDate ? 'dash-to-date-err' : undefined}
            />
            {fieldErrors.toDate && (
              <span id="dash-to-date-err" className="dash-ov-field-error" role="alert">
                {fieldErrors.toDate}
              </span>
            )}
          </div>

          <div className="dash-ov-field">
            <label htmlFor="dash-area-select">Khu vực</label>
            <select
              id="dash-area-select"
              value={draftFilter.areaId}
              onChange={e => onSelectArea(e.target.value)}
              aria-invalid={Boolean(fieldErrors.scope)}
            >
              <option value="">Tất cả khu vực</option>
              {areas.map(area => (
                <option key={area.id} value={area.id}>
                  {area.active ? area.name : `${area.name} (${area.statusLabel || dashboardMessages.inactiveLabel})`}
                </option>
              ))}
            </select>
          </div>

          <div className="dash-ov-field">
            <label htmlFor="dash-building-select">Tòa nhà</label>
            <select
              id="dash-building-select"
              value={draftFilter.buildingId}
              onChange={e => onSelectBuilding(e.target.value)}
              aria-invalid={Boolean(fieldErrors.scope)}
            >
              <option value="">Tất cả tòa nhà</option>
              {buildings.map(building => (
                <option key={building.id} value={building.id}>
                  {building.active
                    ? building.name
                    : `${building.name} (${building.statusLabel || dashboardMessages.inactiveLabel})`}
                </option>
              ))}
            </select>
          </div>

          <div className="dash-ov-filter-actions">
            <button type="submit" className="dash-ov-btn dash-ov-btn-primary" disabled={loading}>
              Áp dụng
            </button>
            <button
              type="button"
              className="dash-ov-btn dash-ov-btn-secondary"
              onClick={onResetDefault}
              disabled={loading}
            >
              Đặt lại mặc định
            </button>
          </div>
        </div>

        {(fieldErrors.scope || fieldErrors.form) && (
          <div className="dash-ov-form-alert" role="alert">
            {fieldErrors.scope || fieldErrors.form}
          </div>
        )}
      </form>
    </section>
  );
};
