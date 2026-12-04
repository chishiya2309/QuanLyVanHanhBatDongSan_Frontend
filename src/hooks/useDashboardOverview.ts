import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  dashboardMessages,
  type DashboardAppliedFilter,
  type DashboardCharts,
  type DashboardFieldErrors,
  type DashboardFilterDraft,
  type DashboardFilterOptions,
  type DashboardPreset,
  type DashboardSummary,
} from '../types/dashboardOverview';
import {
  DashboardApiError,
  fetchDashboardCharts,
  fetchDashboardFilterOptions,
  fetchDashboardSummary,
} from '../services/dashboardApi';
import {
  createDefaultDashboardFilter,
  getVietnamTodayIso,
  hasDashboardFieldErrors,
  resolvePresetDates,
  validateDashboardFilter,
} from '../utils/dashboardValidation';
import { parseDashboardSearch, syncDashboardUrl } from '../utils/dashboardNavigation';

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function mapApiErrorToFieldErrors(error: DashboardApiError): DashboardFieldErrors {
  const msg = error.message;
  if (msg.includes('ngày bắt đầu') || msg.includes('sau ngày kết thúc')) {
    return { fromDate: msg };
  }
  if (msg.includes('ngày kết thúc') || msg.includes('vượt quá ngày hiện tại')) {
    return { toDate: msg };
  }
  if (msg.includes('Khu vực') || msg.includes('Tòa nhà') || msg.includes('tòa nhà')) {
    return { scope: msg };
  }
  return { form: msg };
}

function draftFromApplied(applied: DashboardAppliedFilter): DashboardFilterDraft {
  return {
    preset: (applied.preset as DashboardPreset | null) ?? '',
    fromDate: applied.fromDate,
    toDate: applied.toDate,
    areaId: applied.areaId ?? '',
    buildingId: applied.buildingId ?? '',
  };
}

function hasAnySummaryError(summary: DashboardSummary): boolean {
  return (
    summary.roomStatusBlock.status === 'ERROR'
    || summary.debtBlock.status === 'ERROR'
    || summary.financeBlock.status === 'ERROR'
  );
}

function hasAnyChartError(charts: DashboardCharts): boolean {
  return (
    charts.financeChartBlock.status === 'ERROR'
    || charts.occupancyChartBlock.status === 'ERROR'
  );
}

export interface UseDashboardOverviewResult {
  todayIso: string;
  draftFilter: DashboardFilterDraft;
  appliedFilter: DashboardAppliedFilter | null;
  filterOptions: DashboardFilterOptions;
  filteredBuildings: DashboardFilterOptions['buildings'];
  fieldErrors: DashboardFieldErrors;
  summary: DashboardSummary | null;
  charts: DashboardCharts | null;
  summaryLoading: boolean;
  chartsLoading: boolean;
  refreshing: boolean;
  summaryError: string | null;
  chartsError: string | null;
  forbidden: boolean;
  refreshedAtDisplay: string | null;
  selectPreset: (preset: DashboardPreset) => void;
  setFromDate: (value: string) => void;
  setToDate: (value: string) => void;
  selectArea: (areaId: string) => void;
  selectBuilding: (buildingId: string) => void;
  applyFilter: () => Promise<void>;
  resetDefault: () => Promise<void>;
  refreshData: () => Promise<void>;
  retrySummary: () => Promise<void>;
  retryCharts: () => Promise<void>;
}

export function useDashboardOverview(enabled: boolean): UseDashboardOverviewResult {
  const todayIso = useMemo(() => getVietnamTodayIso(), []);
  const initialDraft = useMemo(
    () => parseDashboardSearch(typeof window !== 'undefined' ? window.location.search : '', todayIso),
    [todayIso],
  );

  const [draftFilter, setDraftFilter] = useState<DashboardFilterDraft>(initialDraft);
  const [appliedFilter, setAppliedFilter] = useState<DashboardAppliedFilter | null>(null);
  const [filterOptions, setFilterOptions] = useState<DashboardFilterOptions>({ areas: [], buildings: [] });
  const [fieldErrors, setFieldErrors] = useState<DashboardFieldErrors>({});

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [charts, setCharts] = useState<DashboardCharts | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [chartsLoading, setChartsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [chartsError, setChartsError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const activeRequestRef = useRef<AbortController | null>(null);
  const optionsRequestRef = useRef<AbortController | null>(null);

  const filteredBuildings = useMemo(() => {
    if (!draftFilter.areaId) return filterOptions.buildings;
    return filterOptions.buildings.filter(b => b.areaId === draftFilter.areaId);
  }, [draftFilter.areaId, filterOptions.buildings]);

  const loadDashboard = useCallback(
    async (targetFilter: DashboardFilterDraft, options: { refresh: boolean; isFilterSubmit: boolean }) => {
      activeRequestRef.current?.abort();
      const controller = new AbortController();
      activeRequestRef.current = controller;

      setSummaryLoading(true);
      setChartsLoading(true);
      if (options.refresh) setRefreshing(true);
      setSummaryError(null);
      setChartsError(null);

      const [summaryResult, chartsResult] = await Promise.allSettled([
        fetchDashboardSummary(targetFilter, options.refresh, controller.signal),
        fetchDashboardCharts(targetFilter, options.refresh, controller.signal),
      ]);

      if (controller.signal.aborted) return;

      let validationRejected = false;
      let nextApplied: DashboardAppliedFilter | null = null;
      let anyFailure = false;

      if (summaryResult.status === 'fulfilled') {
        const data = summaryResult.value;
        setSummary(data);
        if (hasAnySummaryError(data)) {
          anyFailure = true;
        } else {
          nextApplied = data.appliedFilter;
        }
      } else {
        const err = summaryResult.reason;
        if (!isAbortError(err)) {
          anyFailure = true;
          if (err instanceof DashboardApiError) {
            if (err.status === 403) {
              setForbidden(true);
            } else if (err.status === 400 || err.status === 404) {
              validationRejected = true;
              setFieldErrors(mapApiErrorToFieldErrors(err));
            } else if (err.status !== 401) {
              setSummaryError(err.message || dashboardMessages.kpiLoadError);
            }
          } else {
            setSummaryError(dashboardMessages.kpiLoadError);
          }
        }
      }

      if (chartsResult.status === 'fulfilled') {
        const data = chartsResult.value;
        setCharts(data);
        if (hasAnyChartError(data)) {
          anyFailure = true;
        } else if (!nextApplied) {
          nextApplied = data.appliedFilter;
        }
      } else {
        const err = chartsResult.reason;
        if (!isAbortError(err)) {
          anyFailure = true;
          if (err instanceof DashboardApiError) {
            if (err.status === 403) {
              setForbidden(true);
            } else if (err.status === 400 || err.status === 404) {
              validationRejected = true;
              setFieldErrors(prev => (hasDashboardFieldErrors(prev) ? prev : mapApiErrorToFieldErrors(err)));
            } else if (err.status !== 401) {
              setChartsError(err.message || dashboardMessages.chartLoadError);
            }
          } else {
            setChartsError(dashboardMessages.chartLoadError);
          }
        }
      }

      // Only commit new appliedFilter & URL when the filter succeeded cleanly (UC09 4l/7m/11f-11k)
      if (!validationRejected && nextApplied && (!options.isFilterSubmit || !anyFailure)) {
        setFieldErrors({});
        setAppliedFilter(nextApplied);
        syncDashboardUrl(nextApplied);
      }

      setSummaryLoading(false);
      setChartsLoading(false);
      setRefreshing(false);
    },
    [],
  );

  useEffect(() => {
    if (!enabled) return;

    const optController = new AbortController();
    optionsRequestRef.current = optController;

    fetchDashboardFilterOptions(undefined, optController.signal)
      .then(opts => {
        if (!optController.signal.aborted) {
          setFilterOptions(opts);
        }
      })
      .catch(err => {
        if (isAbortError(err)) return;
        if (err instanceof DashboardApiError && err.status === 403) {
          setForbidden(true);
        }
      });

    const initialTimer = Promise.resolve().then(() => {
      if (!optController.signal.aborted) {
        void loadDashboard(initialDraft, { refresh: false, isFilterSubmit: false });
      }
    });
    void initialTimer;

    return () => {
      optController.abort();
      activeRequestRef.current?.abort();
    };
  }, [enabled, initialDraft, loadDashboard]);

  const selectPreset = useCallback(
    (preset: DashboardPreset) => {
      const { fromDate, toDate } = resolvePresetDates(preset, todayIso);
      setDraftFilter(prev => ({ ...prev, preset, fromDate, toDate }));
      setFieldErrors({});
    },
    [todayIso],
  );

  const setFromDate = useCallback((value: string) => {
    setDraftFilter(prev => ({ ...prev, preset: '', fromDate: value }));
    setFieldErrors(prev => ({ ...prev, fromDate: undefined, form: undefined }));
  }, []);

  const setToDate = useCallback((value: string) => {
    setDraftFilter(prev => ({ ...prev, preset: '', toDate: value }));
    setFieldErrors(prev => ({ ...prev, toDate: undefined, form: undefined }));
  }, []);

  const selectArea = useCallback(
    (areaId: string) => {
      setDraftFilter(prev => {
        const stillValidBuilding =
          !areaId
          || !prev.buildingId
          || filterOptions.buildings.some(b => b.id === prev.buildingId && b.areaId === areaId);
        return {
          ...prev,
          areaId,
          buildingId: stillValidBuilding ? prev.buildingId : '',
        };
      });
      setFieldErrors(prev => ({ ...prev, scope: undefined }));
    },
    [filterOptions.buildings],
  );

  const selectBuilding = useCallback((buildingId: string) => {
    setDraftFilter(prev => ({ ...prev, buildingId }));
    setFieldErrors(prev => ({ ...prev, scope: undefined }));
  }, []);

  const applyFilter = useCallback(async () => {
    const errors = validateDashboardFilter(draftFilter, todayIso, filterOptions.buildings);
    if (hasDashboardFieldErrors(errors)) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    await loadDashboard(draftFilter, { refresh: false, isFilterSubmit: true });
  }, [draftFilter, filterOptions.buildings, loadDashboard, todayIso]);

  const resetDefault = useCallback(async () => {
    const defaults = createDefaultDashboardFilter(todayIso);
    setDraftFilter(defaults);
    setFieldErrors({});
    await loadDashboard(defaults, { refresh: false, isFilterSubmit: true });
  }, [loadDashboard, todayIso]);

  const refreshData = useCallback(async () => {
    const target = appliedFilter ? draftFromApplied(appliedFilter) : draftFilter;
    await loadDashboard(target, { refresh: true, isFilterSubmit: false });
  }, [appliedFilter, draftFilter, loadDashboard]);

  const retrySummary = useCallback(async () => {
    const target = appliedFilter ? draftFromApplied(appliedFilter) : draftFilter;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await fetchDashboardSummary(target, true);
      setSummary(data);
      if (!hasAnySummaryError(data) && !appliedFilter) {
        setAppliedFilter(data.appliedFilter);
      }
    } catch (err) {
      if (!isAbortError(err)) {
        if (err instanceof DashboardApiError && err.status === 403) {
          setForbidden(true);
        } else if (!(err instanceof DashboardApiError && err.status === 401)) {
          setSummaryError(err instanceof Error ? err.message : dashboardMessages.kpiLoadError);
        }
      }
    } finally {
      setSummaryLoading(false);
    }
  }, [appliedFilter, draftFilter]);

  const retryCharts = useCallback(async () => {
    const target = appliedFilter ? draftFromApplied(appliedFilter) : draftFilter;
    setChartsLoading(true);
    setChartsError(null);
    try {
      const data = await fetchDashboardCharts(target, true);
      setCharts(data);
    } catch (err) {
      if (!isAbortError(err)) {
        if (err instanceof DashboardApiError && err.status === 403) {
          setForbidden(true);
        } else if (!(err instanceof DashboardApiError && err.status === 401)) {
          setChartsError(err instanceof Error ? err.message : dashboardMessages.chartLoadError);
        }
      }
    } finally {
      setChartsLoading(false);
    }
  }, [appliedFilter, draftFilter]);

  const refreshedAtDisplay = summary?.refreshedAtDisplay ?? charts?.refreshedAtDisplay ?? null;

  return {
    todayIso,
    draftFilter,
    appliedFilter,
    filterOptions,
    filteredBuildings,
    fieldErrors,
    summary,
    charts,
    summaryLoading,
    chartsLoading,
    refreshing,
    summaryError,
    chartsError,
    forbidden,
    refreshedAtDisplay,
    selectPreset,
    setFromDate,
    setToDate,
    selectArea,
    selectBuilding,
    applyFilter,
    resetDefault,
    refreshData,
    retrySummary,
    retryCharts,
  };
}
