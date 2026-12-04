import { describe, expect, it } from 'vitest';
import { dashboardMessages } from '../src/types/dashboardOverview';
import {
  getVietnamGreeting,
  resolvePresetDates,
  validateDashboardFilter,
} from '../src/utils/dashboardValidation';

describe('dashboardValidation', () => {
  const today = '2026-05-15';

  it('resolves all 6 quick presets accurately', () => {
    expect(resolvePresetDates('THIS_MONTH', today)).toEqual({ fromDate: '2026-05-01', toDate: '2026-05-15' });
    expect(resolvePresetDates('LAST_MONTH', today)).toEqual({ fromDate: '2026-04-01', toDate: '2026-04-30' });
    expect(resolvePresetDates('LAST_7_DAYS', today)).toEqual({ fromDate: '2026-05-09', toDate: '2026-05-15' });
    expect(resolvePresetDates('LAST_30_DAYS', today)).toEqual({ fromDate: '2026-04-16', toDate: '2026-05-15' });
    expect(resolvePresetDates('THIS_QUARTER', today)).toEqual({ fromDate: '2026-04-01', toDate: '2026-05-15' });
    expect(resolvePresetDates('THIS_YEAR', today)).toEqual({ fromDate: '2026-01-01', toDate: '2026-05-15' });
  });

  it('validates missing fromDate or toDate (11f)', () => {
    expect(
      validateDashboardFilter({ preset: '', fromDate: '', toDate: '2026-05-10', areaId: '', buildingId: '' }, today, []),
    ).toEqual({ fromDate: dashboardMessages.missingFromDate });

    expect(
      validateDashboardFilter({ preset: '', fromDate: '2026-05-01', toDate: '', areaId: '', buildingId: '' }, today, []),
    ).toEqual({ toDate: dashboardMessages.missingToDate });
  });

  it('validates date order (11g), future toDate (11h), and max 24 months (11i)', () => {
    expect(
      validateDashboardFilter(
        { preset: '', fromDate: '2026-05-12', toDate: '2026-05-10', areaId: '', buildingId: '' },
        today,
        [],
      ),
    ).toEqual({ fromDate: dashboardMessages.invalidDateOrder });

    expect(
      validateDashboardFilter(
        { preset: '', fromDate: '2026-05-01', toDate: '2026-05-16', areaId: '', buildingId: '' },
        today,
        [],
      ),
    ).toEqual({ toDate: dashboardMessages.toDateInFuture });

    expect(
      validateDashboardFilter(
        { preset: '', fromDate: '2024-05-14', toDate: '2026-05-15', areaId: '', buildingId: '' },
        today,
        [],
      ),
    ).toEqual({ form: dashboardMessages.rangeTooLong });

    // Exactly 24 months is valid
    expect(
      validateDashboardFilter(
        { preset: '', fromDate: '2024-05-15', toDate: '2026-05-15', areaId: '', buildingId: '' },
        today,
        [],
      ),
    ).toEqual({});
  });

  it('returns Vietnamese greeting matching GMT+7 hour', () => {
    expect(getVietnamGreeting(new Date('2026-05-15T01:00:00Z'))).toBe('Chào buổi sáng'); // 08:00 GMT+7
    expect(getVietnamGreeting(new Date('2026-05-15T05:00:00Z'))).toBe('Chào buổi trưa'); // 12:00 GMT+7
    expect(getVietnamGreeting(new Date('2026-05-15T08:00:00Z'))).toBe('Chào buổi chiều'); // 15:00 GMT+7
    expect(getVietnamGreeting(new Date('2026-05-15T13:00:00Z'))).toBe('Chào buổi tối'); // 20:00 GMT+7
    expect(getVietnamGreeting(new Date('2026-05-15T20:00:00Z'))).toBe('Chào buổi tối'); // 03:00 GMT+7
  });

  it('validates building belongs to selected area (11k)', () => {
    const buildings = [{ id: 'b1', areaId: 'a2', name: 'Tòa B1', active: true, statusLabel: null }];
    expect(
      validateDashboardFilter(
        { preset: '', fromDate: '2026-05-01', toDate: '2026-05-15', areaId: 'a1', buildingId: 'b1' },
        today,
        buildings,
      ),
    ).toEqual({ scope: dashboardMessages.buildingNotInArea });
  });
});
